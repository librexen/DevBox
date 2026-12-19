import ipaddr from "ipaddr.js";
import providers from "./providers.json";

export type Provider = keyof typeof providers;
export const providerIds = Object.keys(providers) as Provider[];
export type Details = [string, string][];

const specialRanges: Record<string, string> = {
  loopback: "回环地址",
  private: "私有地址",
  uniqueLocal: "唯一本地地址",
  linkLocal: "链路本地地址",
  unspecified: "未指定地址",
  multicast: "组播地址",
  broadcast: "广播地址",
  carrierGradeNat: "运营商级 NAT 共享地址",
  benchmarking: "基准测试地址"
};

export function parseAddress(value: string) {
  const text = value.trim();
  if (!text || text.length > 45 || !/^[\da-f:.]+$/i.test(text)) return null;
  if (text.includes(":") ? !ipaddr.IPv6.isValid(text) : !ipaddr.IPv4.isValidFourPartDecimal(text)) return null;

  // Classify IPv4-mapped IPv6 by the embedded address, including private ranges.
  const addr = ipaddr.process(text);
  const range = addr.range();
  // Restrict IPv6 geolocation to global unicast (2000::/3).
  const reservedV6 = addr instanceof ipaddr.IPv6 && (addr.parts[0] < 0x2000 || addr.parts[0] >= 0x4000);
  const local = range === "unicast" && !reservedV6 ? null : specialRanges[range] ?? "保留或特殊用途地址";
  return { ip: addr.toString(), local };
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

function field(value: unknown) {
  return typeof value === "number" || typeof value === "string" ? String(value).trim() : "";
}

export function readDetails(provider: Provider, response: unknown, target: string | null): Details {
  const root = record(response);
  const success = {
    ipwhois: root.success === true,
    ip9: root.ret === 200,
    mir6: root.code === 200
  };
  if (!success[provider]) {
    const reason = field(root.message ?? root.msg);
    throw new Error(reason ? `查询失败，${reason.slice(0, 120)}` : "查询服务未返回有效结果");
  }

  const data = provider === "ipwhois" ? root : record(root.data);
  const address = parseAddress(field(data.ip));
  if (!address || address.local || (target && address.ip !== target)) {
    throw new Error("服务返回的 IP 地址无效或与查询地址不符");
  }

  const connection = record(data.connection);
  const timezone = record(data.timezone);
  const lat = field(data.latitude ?? data.lat);
  const lon = field(data.longitude ?? data.lng ?? data.lon);
  const asn = field(connection.asn);
  const rows: Details = [];
  function add(label: string, value: unknown) {
    const text = field(value);
    if (text) rows.push([label, text]);
  }

  add(target ? "IP 地址" : "我的公网 IP", address.ip);
  add("IP 类型", address.ip.includes(":") ? "IPv6" : "IPv4");
  add("国家 / 地区", data.country);
  add("省 / 州", data.region ?? data.prov ?? data.province);
  add("城市", data.city);
  add("区县", data.area ?? data.districts);
  add("运营商", connection.isp ?? data.isp);
  add("所属组织", connection.org ?? data.org);
  if (asn) add("ASN", `AS${asn}`);
  add("网络类型", data.net ?? data.ip_type);
  add("数据中心", data.idc);
  add("域名", connection.domain);
  add("邮编", data.postal ?? data.post_code ?? data.zipcode ?? data.zip);
  add("区号", data.area_code ?? data.areacode);
  if (lon && lat) add("经纬度", `${lon}, ${lat}`);
  add("时区", timezone.id ?? data.timezone);
  add("UTC 偏移", timezone.utc);
  return rows;
}
