import { copyText } from "../../shared/clipboard";
import { Check, Copy, FolderOpen, ImageIcon, ImagePlus, Search, ShieldCheck, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ExifField, PhotoInfo } from "./read";
import "./exif.css";

const accepted = ".jpg,.jpeg,.png,.heic,.heif,.webp,.tif,.tiff,.avif";
const formats = "JPEG、PNG、HEIC、WebP、TIFF、AVIF";

function fileSize(bytes: number) {
  if (bytes < 1024) return bytes + " B";
  return bytes < 1024 ** 2 ? (bytes / 1024).toFixed(1) + " KB" : (bytes / 1024 ** 2).toFixed(2) + " MB";
}

function FieldTable({ fields }: { fields: ExifField[] }) {
  const [query, setQuery] = useState("");
  const [feedback, setFeedback] = useState("");
  const search = query.trim().toLowerCase();
  const groups = new Map<string, ExifField[]>();
  const visible = fields.filter(({ key, label, group, value }) =>
    [key, label, group, value].some(text => text.toLowerCase().includes(search))
  );
  for (const field of visible) {
    if (!groups.has(field.group)) groups.set(field.group, []);
    groups.get(field.group)!.push(field);
  }

  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(""), 1600);
    return () => clearTimeout(timer);
  }, [feedback]);

  async function copy(text: string, key: string) {
    try {
      await copyText(text);
      setFeedback(key);
    } catch {
      setFeedback("error");
    }
  }

  if (!fields.length) return (
    <div className="exif-message" role="status">
      <strong>未检测到 EXIF 信息</strong>
      <span>截图或经过压缩的图片可能没有拍摄信息，可以换一张相机原图试试。</span>
    </div>
  );

  return (
    <>
      <div className="exif-controls">
        <label>
          <Search size={15} />
          <input type="search" aria-label="搜索 EXIF" placeholder="搜索字段或值" value={query}
            onChange={event => { setQuery(event.currentTarget.value); setFeedback(""); }} />
        </label>
        <span>{search ? visible.length + " / " : ""}{fields.length} 项</span>
        <button disabled={!visible.length}
          onClick={() => copy(visible.map(field => field.key + ": " + field.value).join("\n"), "all")}>
          {feedback === "all" ? <><Check />已复制</> : <><Copy />{search ? "复制结果" : "复制全部"}</>}
        </button>
      </div>
      {feedback === "error" && <div className="error-text" role="alert">复制失败，请检查剪贴板权限。</div>}
      {!visible.length && <div className="exif-message" role="status">没有匹配的字段</div>}
      {Array.from(groups, ([group, rows]) => (
        <table key={group} className="exif-table">
          <caption>{group}</caption>
          <tbody>
            {rows.map(({ label, key, value }) => (
              <tr key={key}>
                <th scope="row">{label}{key !== label && <small>{key}</small>}</th>
                <td>{value}</td>
                <td>
                  <button className="exif-icon" aria-label={"复制" + label} title={"复制" + label}
                    onClick={() => copy(value, key)}>
                    {feedback === key ? <Check /> : <Copy />}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </>
  );
}

function Preview({ file }: { file: File }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return src ? <img src={src} alt="图片预览" onError={() => setSrc("")} /> : <ImageIcon size={26} />;
}

export default function ExifTool() {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [file, setFile] = useState<File>();
  const [info, setInfo] = useState<PhotoInfo>();
  const [error, setError] = useState("");

  function choose(files: FileList | null) {
    if (!files?.length || (files.length === 1 && files[0] === file)) return;
    setInfo(undefined);
    setError(files.length > 1 ? "请一次选择一张图片。" : "");
    setFile(files.length === 1 ? files[0] : undefined);
  }

  useEffect(() => {
    if (!file) return;
    let active = true;
    import("./read").then(({ readPhoto }) => readPhoto(file)).then(result => {
      if (active) setInfo(result);
    }).catch(() => {
      if (active) {
        setFile(undefined);
        setError("无法读取这张图片，请检查文件是否损坏或格式是否受支持。");
      }
    });
    return () => { active = false; };
  }, [file]);

  return (
    <section className={"exif-tool" + (dragging ? " is-dragging" : "")} aria-label="图片 EXIF 信息"
      onDragOver={event => {
        event.preventDefault();
        if (event.dataTransfer.types?.includes("Files")) {
          event.dataTransfer.dropEffect = "copy";
          setDragging(true);
        }
      }}
      onDragLeave={event => {
        if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) setDragging(false);
      }}
      onDrop={event => {
        event.preventDefault();
        setDragging(false);
        choose(event.dataTransfer.files);
      }}>
      <input type="file" hidden ref={input} aria-label="本机图片" accept={accepted}
        onChange={event => {
          choose(event.currentTarget.files);
          event.currentTarget.value = "";
        }} />
      {!file ? (
        <div className="exif-empty">
          <button className="exif-drop" onClick={() => input.current?.click()} aria-label="选择本机图片">
            <span className="exif-symbol"><ImagePlus size={30} strokeWidth={1.6} /></span>
            <strong>{dragging ? "松开鼠标读取图片" : "将图片拖到这里"}</strong>
            <span>支持 {formats}</span>
            <span className="exif-choose"><FolderOpen size={15} />选择本机图片</span>
          </button>
          {error && <div role="alert" className="error-text">{error}</div>}
          <div className="exif-private"><ShieldCheck size={15} />仅在本机读取，不上传图片或保存历史</div>
        </div>
      ) : (
        <div className="exif-result">
          <div className="exif-summary">
            <div className="exif-preview">{info ? <Preview file={file} /> : <ImageIcon size={26} />}</div>
            <div className="exif-name">
              <strong title={file.name}>{file.name}</strong>
              <span>{[info?.format, info?.dimensions, fileSize(file.size)].filter(Boolean).join("  ·  ")}</span>
            </div>
            <button onClick={() => input.current?.click()}><FolderOpen />更换图片</button>
            <button className="exif-icon" aria-label="移除图片" title="移除图片"
              onClick={() => { setFile(undefined); setInfo(undefined); }}><X /></button>
          </div>
          {info ? <FieldTable fields={info.fields} /> : <div className="exif-message" role="status">正在读取图片…</div>}
          {dragging && <div className="exif-overlay">松开鼠标更换图片</div>}
        </div>
      )}
    </section>
  );
}
