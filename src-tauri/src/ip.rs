use reqwest::{redirect::Policy, Client, StatusCode};
use serde::Deserialize;
use serde_json::Value;
use std::{collections::HashMap, net::IpAddr, sync::LazyLock, time::Duration};

#[derive(Deserialize)]
struct Provider {
    website: String,
    lookup: String,
    #[serde(rename = "self")]
    public_ip: String,
}

// Both the desktop client and the browser preview use the same fixed endpoints.
static PROVIDERS: LazyLock<HashMap<String, Provider>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../src/tools/ip/providers.json"))
        .expect("invalid IP provider configuration")
});

static CLIENT: LazyLock<reqwest::Result<Client>> = LazyLock::new(|| {
    Client::builder()
        .redirect(Policy::none())
        .timeout(Duration::from_secs(5))
        .user_agent("DevBox")
        .build()
});

fn provider_config(provider: &str) -> Result<&'static Provider, &'static str> {
    PROVIDERS.get(provider).ok_or("未知的 IP 查询服务")
}

// The WebView passes a provider ID, never a URL or a user-entered address.
#[tauri::command]
pub async fn open_ip_provider(provider: String) -> Result<(), &'static str> {
    let website = &provider_config(&provider)?.website;
    open::that_detached(website).map_err(|_| "无法打开浏览器")
}

fn endpoint(provider: &str, ip: Option<IpAddr>) -> Result<String, String> {
    let config = provider_config(provider)?;
    let Some(ip) = ip else {
        return Ok(config.public_ip.clone());
    };
    let ip = ip.to_canonical();
    let local = match ip {
        IpAddr::V4(v4) => {
            v4.is_private()
                || v4.is_link_local()
                || v4.is_documentation()
                || matches!(v4.octets(), [0 | 240..=255, ..] | [100, 64..=127, ..] | [198, 18..=19, ..])
        }
        IpAddr::V6(v6) => {
            !(0x2000..0x4000).contains(&v6.segments()[0])
                || v6.segments()[..2] == [0x2001, 0xdb8]
        }
    };
    if local || ip.is_loopback() || ip.is_multicast() || ip.is_unspecified() {
        return Err("特殊用途地址无需联网查询".into());
    }
    Ok(config.lookup.replace("{ip}", &ip.to_string()))
}

fn request_error(error: reqwest::Error) -> String {
    if error.is_timeout() {
        "查询超时，请稍后重试".into()
    } else {
        "无法连接查询服务，请检查网络连接".into()
    }
}

#[tauri::command]
pub async fn lookup_ip(provider: String, ip: Option<IpAddr>) -> Result<Value, String> {
    let url = endpoint(&provider, ip)?;
    let client = CLIENT.as_ref().map_err(|_| "无法初始化网络连接")?;
    let mut response = client.get(url).send().await.map_err(request_error)?;
    match response.status() {
        StatusCode::TOO_MANY_REQUESTS => return Err("已达到查询频率限制，请稍后重试".into()),
        status if !status.is_success() => return Err(format!("查询服务返回 HTTP {}", status.as_u16())),
        _ => {}
    }
    let mut body = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(request_error)? {
        if body.len() + chunk.len() > 64 * 1024 {
            return Err("查询服务返回的数据过大".into());
        }
        body.extend_from_slice(&chunk);
    }
    serde_json::from_slice(&body).map_err(|_| "查询服务返回的数据格式异常".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_accepts_known_providers_and_public_targets() {
        assert!(endpoint("https://example.com", None).is_err());
        for ip in ["127.0.0.1", "10.1.2.3", "100.64.0.1", "::1", "fc00::1", "::ffff:192.168.1.1"] {
            assert!(endpoint("ipwhois", Some(ip.parse().unwrap())).is_err());
        }
    }

    #[test]
    fn distinguishes_public_ip_requests_from_target_lookups() {
        assert_eq!(PROVIDERS.len(), 3);
        for provider in ["ipwhois", "ip9", "mir6"] {
            let site = reqwest::Url::parse(&provider_config(provider).unwrap().website).unwrap();
            assert_eq!(site.scheme(), "https");
            assert!(site.query().is_none());
            let own = endpoint(provider, None).unwrap();
            assert!(!own.contains("{ip}"));
            assert!(own.starts_with("https://"));
            for target in ["8.8.8.8", "2606:4700:4700::1111"] {
                let url = endpoint(provider, Some(target.parse().unwrap())).unwrap();
                assert!(url.contains(target));
                assert_eq!(url.split('/').nth(2), own.split('/').nth(2));
            }
        }
    }

    #[test]
    #[ignore = "contacts external services using a public DNS address"]
    fn live_provider_lookup() {
        let target = "223.5.5.5";
        let mut failures = Vec::new();
        for provider in PROVIDERS.keys() {
            let result = tauri::async_runtime::block_on(lookup_ip(
                provider.clone(), Some(target.parse().unwrap()),
            ));
            match result {
                Ok(value) if [&value["ip"], &value["data"]["ip"]]
                    .iter().any(|ip| ip.as_str() == Some(target)) => {}
                Ok(_) => failures.push(format!("{provider}: unexpected response")),
                Err(error) => failures.push(format!("{provider}: {error}")),
            }
        }
        assert!(failures.is_empty(), "{failures:?}");
    }
}
