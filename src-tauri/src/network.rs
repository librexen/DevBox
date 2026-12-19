use reqwest::{header, redirect, Client, Method, Url};
use serde::{Deserialize, Serialize};
use std::{
    error::Error,
    io::ErrorKind,
    net::SocketAddr,
    sync::LazyLock,
    time::{Duration, Instant},
};
use tokio::net::{lookup_host, TcpStream};

const MAX_BODY: usize = 2 * 1024 * 1024;
static HTTP: LazyLock<reqwest::Result<Client>> = LazyLock::new(|| {
    Client::builder()
        .redirect(redirect::Policy::none())
        .user_agent("DevBox")
        .build()
});

type Headers = Vec<(String, String)>;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HttpRequest {
    method: String,
    url: String,
    headers: Headers,
    body: Option<String>,
    timeout_ms: u64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HttpResponse {
    status: u16,
    reason: String,
    headers: Headers,
    body: String,
    bytes: usize,
    truncated: bool,
    elapsed_ms: u64,
}

fn timeout(ms: u64) -> Result<Duration, &'static str> {
    if !(1..=60000).contains(&ms) {
        return Err("超时时间应为 1 至 60000 毫秒");
    }
    Ok(Duration::from_millis(ms))
}

fn build_request(input: HttpRequest) -> Result<reqwest::RequestBuilder, &'static str> {
    let url = Url::parse(&input.url).map_err(|_| "请输入有效的 URL")?;
    if !matches!(url.scheme(), "http" | "https") || !url.has_host() {
        return Err("仅支持 HTTP 或 HTTPS 地址");
    }
    if !url.username().is_empty() || url.password().is_some() {
        return Err("请勿在 URL 中填写账号或密码");
    }
    let method = match input.method.as_str() {
        "GET" => Method::GET,
        "POST" => Method::POST,
        "PUT" => Method::PUT,
        "PATCH" => Method::PATCH,
        "DELETE" => Method::DELETE,
        "HEAD" => Method::HEAD,
        "OPTIONS" => Method::OPTIONS,
        _ => return Err("不支持的请求方法"),
    };
    let mut headers = header::HeaderMap::new();
    if input.headers.len() > 128 {
        return Err("请求头不能超过 128 项");
    }
    for (name, value) in input.headers {
        let key = header::HeaderName::from_bytes(name.as_bytes()).map_err(|_| "请求头名称无效")?;
        if matches!(key, header::CONTENT_LENGTH | header::TRANSFER_ENCODING) {
            return Err("请移除 Content-Length 和 Transfer-Encoding，请求长度由客户端计算");
        }
        let value = header::HeaderValue::from_str(&value).map_err(|_| "请求头值无效")?;
        headers.append(key, value);
    }
    let mut request = HTTP
        .as_ref()
        .map_err(|_| "无法初始化 HTTP 客户端")?
        .request(method, url)
        .headers(headers)
        .timeout(timeout(input.timeout_ms)?);
    if let Some(body) = input.body {
        if body.len() > MAX_BODY {
            return Err("请求体不能超过 2 MiB");
        }
        request = request.body(body);
    }
    Ok(request)
}

// Never surface a reqwest error verbatim: it can contain the full request URL.
fn http_error(error: reqwest::Error) -> &'static str {
    if error.is_timeout() {
        return "HTTP 请求超时";
    }
    let mut source = error.source();
    while let Some(cause) = source {
        if let Some(io) = cause.downcast_ref::<std::io::Error>() {
            if io.kind() == ErrorKind::ConnectionRefused {
                return "连接被拒绝，请检查目标服务和端口";
            }
        }
        let description = cause.to_string().to_lowercase();
        if description.contains("dns") || description.contains("lookup address") {
            return "DNS 解析失败，请检查主机名";
        }
        if ["tls", "ssl", "certificate"].iter().any(|s| description.contains(s)) {
            return "TLS 连接失败，请检查证书和协议";
        }
        source = cause.source();
    }
    if error.is_connect() {
        "无法连接目标服务，请检查地址和网络"
    } else if error.is_body() {
        "读取响应体失败"
    } else {
        "请求失败，请检查请求参数及网络连接"
    }
}

#[tauri::command]
pub async fn send_http_request(request: HttpRequest) -> Result<HttpResponse, &'static str> {
    let request = build_request(request)?;
    let start = Instant::now();
    let mut response = request.send().await.map_err(http_error)?;
    let status = response.status();
    let headers = response
        .headers()
        .iter()
        .map(|(key, value)| {
            (key.to_string(), String::from_utf8_lossy(value.as_bytes()).into_owned())
        })
        .collect();
    let mut data = Vec::new();
    let mut truncated = false;
    while let Some(chunk) = response.chunk().await.map_err(http_error)? {
        let available = MAX_BODY - data.len();
        data.extend_from_slice(&chunk[..available.min(chunk.len())]);
        if chunk.len() > available {
            truncated = true;
            break;
        }
    }
    Ok(HttpResponse {
        status: status.as_u16(),
        reason: status.canonical_reason().unwrap_or_default().to_owned(),
        headers,
        bytes: data.len(),
        body: String::from_utf8_lossy(&data).into_owned(),
        truncated,
        elapsed_ms: start.elapsed().as_millis() as u64,
    })
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TcpResult {
    elapsed_ms: u64,
    peer: Option<SocketAddr>,
    error: Option<&'static str>,
}

async fn connect(host: &str, port: u16) -> Result<SocketAddr, &'static str> {
    let addresses: Vec<_> = lookup_host((host, port))
        .await
        .map_err(|_| "DNS 解析失败")?
        .collect();
    if addresses.is_empty() {
        return Err("DNS 未返回地址");
    }
    let stream = TcpStream::connect(&addresses[..])
        .await
        .map_err(|e| match e.kind() {
            ErrorKind::ConnectionRefused => "连接被拒绝",
            ErrorKind::TimedOut => "连接超时",
            ErrorKind::PermissionDenied => "没有连接权限",
            ErrorKind::NetworkUnreachable | ErrorKind::HostUnreachable => "网络或主机不可达",
            ErrorKind::ConnectionReset => "连接被重置",
            _ => "无法建立 TCP 连接",
        })?;
    stream.peer_addr().map_err(|_| "无法读取对端地址")
}

#[tauri::command]
pub async fn check_tcp(host: String, port: u16, timeout_ms: u64) -> Result<TcpResult, &'static str> {
    let host = host.trim();
    if host.is_empty()
        || host.len() > 253
        || host.contains(['/', '?', '#', '@'])
        || host.chars().any(char::is_whitespace)
        || (host.contains(':') && host.parse::<std::net::Ipv6Addr>().is_err())
    {
        return Err("请输入有效的域名或 IP 地址");
    }
    if port == 0 {
        return Err("端口范围为 1 至 65535");
    }
    let start = Instant::now();
    // Resolution and all address attempts share a single deadline.
    let outcome = tokio::time::timeout(timeout(timeout_ms)?, connect(host, port))
        .await
        .unwrap_or(Err("连接超时"));
    Ok(TcpResult {
        elapsed_ms: start.elapsed().as_millis() as u64,
        peer: outcome.ok(),
        error: outcome.err(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use tauri::async_runtime::block_on;

    fn sample(url: String) -> HttpRequest {
        HttpRequest {
            method: "POST".into(),
            url,
            headers: vec![("X-Test".into(), "devbox".into())],
            body: Some("hello".into()),
            timeout_ms: 3000,
        }
    }

    #[test]
    fn rejects_invalid_inputs_before_connecting() {
        assert!(build_request(sample("file:///tmp/test".into())).is_err());
        let mut request = sample("https://example.test".into());
        request.headers.push(("X-Foo".into(), "a\r\nb".into()));
        assert!(build_request(request).is_err());
        assert!(block_on(check_tcp("localhost".into(), 0, 3000)).is_err());
        assert!(block_on(check_tcp("localhost".into(), 80, 0)).is_err());
    }

    #[test]
    fn tcp_checks_a_local_listener_and_reports_refusal() {
        let server = TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = server.local_addr().unwrap();
        let probe = || block_on(check_tcp(addr.ip().to_string(), addr.port(), 1500)).unwrap();
        let result = probe();
        assert_eq!(result.peer, Some(addr));
        assert!(result.error.is_none());
        drop(server);
        assert_eq!(probe().error, Some("连接被拒绝"));
    }

    #[test]
    fn sends_http_and_retains_error_response_with_repeated_headers() {
        let server = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}/echo?q=one&q=two", server.local_addr().unwrap());
        let worker = std::thread::spawn(move || {
            let (mut socket, _) = server.accept().unwrap();
            socket.set_read_timeout(Some(Duration::from_secs(2))).unwrap();
            let mut data = Vec::new();
            while !data.ends_with(b"\r\n\r\nhello") {
                let mut buf = [0; 512];
                let count = socket.read(&mut buf).unwrap();
                assert!(count > 0);
                data.extend_from_slice(&buf[..count]);
            }
            let request = String::from_utf8(data).unwrap();
            assert!(request.starts_with("POST /echo?q=one&q=two HTTP/1.1"));
            assert!(request.to_lowercase().contains("x-test: devbox"));
            socket.write_all(b"HTTP/1.1 422 Unprocessable Entity\r\nX-Item: a\r\nX-Item: b\r\nContent-Length: 3\r\n\r\nbad").unwrap();
        });
        let result = block_on(send_http_request(sample(url))).unwrap();
        worker.join().unwrap();
        assert_eq!(result.status, 422);
        assert_eq!(result.body, "bad");
        assert_eq!(result.bytes, 3);
        assert_eq!(result.headers.iter().filter(|(k, _)| k == "x-item").count(), 2);
    }

    #[test]
    fn timeout_does_not_echo_the_url() {
        let server = TcpListener::bind("127.0.0.1:0").unwrap();
        let mut request = sample(format!("http://{}/?private=abc", server.local_addr().unwrap()));
        request.timeout_ms = 80;
        assert_eq!(block_on(send_http_request(request)).unwrap_err(), "HTTP 请求超时");
    }
}
