import { lazy } from "react";
import {
  Binary,
  Braces,
  Cable,
  Camera,
  Clock,
  Code,
  Fingerprint,
  Globe,
  Hash,
  KeyRound,
  Link2,
  MapPin,
  Network,
  Palette,
  Regex,
  Shuffle,
  Type
} from "lucide-react";
import Base64Tool from "./base64/Tool";
import ColorTool from "./color/Tool";
import ExifTool from "./exif/Tool";
import HtmlEntityTool from "./html-entity/Tool";
import HttpTool from "./http/Tool";
import IpTool from "./ip/Tool";
import JwtTool from "./jwt/Tool";
import RandomTool from "./random/Tool";
import RegexTool from "./regex/Tool";
import TcpTool from "./tcp/Tool";
import TimestampTool from "./timestamp/Tool";
import UnicodeTool from "./unicode/Tool";
import type { ToolManifest } from "./types";
import UrlCodecTool from "./url/UrlCodecTool";
import UrlParamsTool from "./url/UrlParamsTool";
import UuidTool from "./uuid/Tool";

export const tools: ToolManifest[] = [
  {
    id: "json",
    name: "JSON 格式化",
    description: "格式化、压缩、校验 JSON。",
    category: "data",
    keywords: ["json", "format", "minify", "校验"],
    icon: Braces,
    permissions: ["local-only"],
    supportsSelection: true,
    component: lazy(() => import("./json/Tool"))
  },
  {
    id: "base64",
    name: "Base64 编解码",
    description: "UTF-8 文本 Base64 编码解码。",
    category: "encoding",
    keywords: ["base64", "b64", "encode", "decode"],
    icon: Binary,
    permissions: ["local-only"],
    supportsSelection: true,
    component: Base64Tool
  },
  {
    id: "url-codec",
    name: "URL 编码解码",
    description: "URL 组件编码和解码。",
    category: "encoding",
    keywords: ["url", "encode", "decode", "percent"],
    icon: Link2,
    permissions: ["local-only"],
    supportsSelection: true,
    component: UrlCodecTool
  },
  {
    id: "jwt",
    name: "JWT 解码",
    description: "解码 JWT header、payload、signature。",
    category: "security",
    keywords: ["jwt", "token", "decode"],
    icon: KeyRound,
    permissions: ["local-only"],
    supportsSelection: true,
    component: JwtTool
  },
  {
    id: "timestamp",
    name: "时间戳转换",
    description: "秒、毫秒和日期时间互转。",
    category: "time",
    keywords: ["timestamp", "time", "date", "时间"],
    icon: Clock,
    permissions: ["local-only"],
    supportsSelection: true,
    component: TimestampTool
  },
  {
    id: "hash",
    name: "哈希计算",
    description: "计算文本 MD5、SHA 系列哈希。",
    category: "security",
    keywords: ["hash", "md5", "sha1", "sha256", "sha512"],
    icon: Hash,
    permissions: ["local-only"],
    supportsSelection: true,
    component: lazy(() => import("./hash/Tool"))
  },
  {
    id: "random",
    name: "随机数生成",
    description: "生成批量随机字符串。",
    category: "text",
    keywords: ["random", "string", "password", "随机"],
    icon: Shuffle,
    permissions: ["local-only"],
    supportsSelection: false,
    component: RandomTool
  },
  {
    id: "uuid",
    name: "UUID 生成",
    description: "批量生成 UUID v4，支持切换大小写和连字符。",
    category: "text",
    keywords: ["uuid", "guid", "v4", "唯一标识符"],
    icon: Fingerprint,
    permissions: ["local-only", "clipboard"],
    supportsSelection: false,
    component: UuidTool
  },
  {
    id: "regex",
    name: "正则测试",
    description: "测试 pattern、flags 和捕获组。",
    category: "text",
    keywords: ["regex", "regexp", "正则"],
    icon: Regex,
    permissions: ["local-only"],
    supportsSelection: false,
    component: RegexTool
  },
  {
    id: "unicode",
    name: "Unicode 转换",
    description: "文本和 Unicode escape 互转。",
    category: "encoding",
    keywords: ["unicode", "escape", "emoji"],
    icon: Type,
    permissions: ["local-only"],
    supportsSelection: true,
    component: UnicodeTool
  },
  {
    id: "html-entity",
    name: "HTML 实体",
    description: "HTML 实体编码和解码。",
    category: "encoding",
    keywords: ["html", "entity", "escape"],
    icon: Code,
    permissions: ["local-only"],
    supportsSelection: true,
    component: HtmlEntityTool
  },
  {
    id: "url-params",
    name: "URL 参数解析",
    description: "展开和生成 URL query 参数。",
    category: "data",
    keywords: ["url", "query", "params", "参数"],
    icon: Network,
    permissions: ["local-only"],
    supportsSelection: true,
    component: UrlParamsTool
  },
  {
    id: "ip",
    name: "IP 地址查询",
    description: "查询公网 IP 和指定 IP 的归属地，可对比多家服务的结果。",
    category: "network",
    keywords: ["ip", "ipv4", "ipv6", "geoip", "network", "ipwhois", "ip9", "米人"],
    icon: MapPin,
    permissions: ["network"],
    supportsSelection: true,
    component: IpTool
  },
  {
    id: "http",
    name: "HTTP 请求",
    description: "发送 HTTP 请求，查看响应，导入或导出 cURL。",
    category: "network",
    keywords: ["http", "https", "curl", "request", "api", "接口"],
    icon: Globe,
    permissions: ["network", "clipboard"],
    supportsSelection: true,
    component: HttpTool
  },
  {
    id: "tcp",
    name: "TCP 调试",
    description: "检测主机与端口的 TCP 连通性和耗时。",
    category: "network",
    keywords: ["tcp", "port", "host", "端口", "连通性"],
    icon: Cable,
    permissions: ["tcp"],
    supportsSelection: true,
    component: TcpTool
  },
  {
    id: "color",
    name: "颜色转换",
    description: "调色盘取色、颜色格式转换、配色方案和取色历史。",
    category: "media",
    keywords: ["color", "hex", "rgb", "hsl", "palette", "颜色", "取色", "配色", "调色盘"],
    icon: Palette,
    permissions: ["local-only", "clipboard"],
    supportsSelection: true,
    component: ColorTool
  },
  {
    id: "exif",
    name: "图片 EXIF 信息",
    description: "选择或拖入本机图片，查看并复制 EXIF 拍摄信息。",
    category: "media",
    keywords: ["exif", "image", "photo", "照片", "拍摄", "相机", "元数据", "GPS"],
    icon: Camera,
    permissions: ["file-read", "clipboard"],
    supportsSelection: false,
    component: ExifTool
  }
];

export function getTool(toolId: string): ToolManifest | undefined {
  return tools.find((tool) => tool.id === toolId);
}
