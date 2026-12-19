import { readFileSync } from "node:fs";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ExifTool from "../../src/tools/exif/Tool";
import App from "../../src/app/App";
import { readPhoto } from "../../src/tools/exif/read";

// A copy of the DevBox icon with synthetic camera and GPS tags, no user photos.
const jpeg = readFileSync("tests/tools/fixtures/camera.jpg");
const png = readFileSync("src-tauri/icons/128x128.png");

function photo(name: string, bytes = jpeg, type = "image/jpeg") {
  const data = new Uint8Array(bytes);
  const file = new File([data], name, { type });
  // jsdom's File lacks the native Blob.arrayBuffer() method.
  file.arrayBuffer = async () => data.buffer;
  return file;
}

function drop(...files: File[]) {
  fireEvent.drop(screen.getByRole("region", { name: "图片 EXIF 信息" }), {
    dataTransfer: { types: ["Files"], files }
  });
}

describe("图片 EXIF 信息", () => {
  const revoke = vi.fn();
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal("URL", class extends URL {
      static createObjectURL = () => "blob:test";
      static revokeObjectURL = revoke;
    });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("reads actual JPEG tags including western longitude, with no network or storage", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const info = await readPhoto(photo("camera.jpg"));
    expect(info.format).toBe("JPEG");
    expect(info.dimensions).toBe("128 × 128");
    expect(Object.fromEntries(info.fields.map(f => [f.key, f.value]))).toMatchObject({
      Make: "DevBox", Model: "Example Camera", DateTimeOriginal: "2025:06:07 10:12:34",
      ExposureTime: "1/250 s", FNumber: "f/2.8", ISOSpeedRatings: "200", FocalLength: "35 mm",
      GPSLatitude: "12.25", GPSLongitude: "-45.5", LensModel: "35mm F2"
    });
    expect(fetch).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
  });

  it("keeps the selected image and filter while switching tools, then releases the preview on exit", async () => {
    const { unmount } = render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "图片 EXIF 信息" }));
    drop(photo("draft.jpg"));
    fireEvent.click(screen.getByRole("button", { name: "切换 颜色转换" }));
    expect(await screen.findByText("Example Camera")).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "切换 图片 EXIF 信息" }));
    expect(screen.getByText("Example Camera")).toBeVisible();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "曝光时间" } });
    fireEvent.click(screen.getByRole("button", { name: "首页" }));
    fireEvent.click(screen.getByRole("button", { name: "图片 EXIF 信息" }));
    expect(screen.getByRole("searchbox")).toHaveValue("曝光时间");
    expect(screen.getByText("draft.jpg")).toBeVisible();
    expect(revoke).not.toHaveBeenCalled();
    unmount();
    expect(revoke).toHaveBeenCalledWith("blob:test");
    expect(localStorage.length).toBe(0);
  });

  it("opens the selector, filters tags and copies the value or filtered rows", async () => {
    const user = userEvent.setup();
    render(<ExifTool />);
    const input = screen.getByLabelText("本机图片");
    const open = vi.spyOn(input, "click");
    await user.click(screen.getByRole("button", { name: "选择本机图片" }));
    expect(open).toHaveBeenCalled();
    await user.upload(input, photo("camera.jpg"));
    expect(await screen.findByText("Example Camera")).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "地理位置" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "复制相机型号" }));
    expect(await navigator.clipboard.readText()).toBe("Example Camera");
    await user.type(screen.getByRole("searchbox"), "曝光时间");
    expect(screen.queryByText("Example Camera")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "复制结果" }));
    expect(await navigator.clipboard.readText()).toBe("ExposureTime: 1/250 s");
    await user.click(screen.getByRole("button", { name: "移除图片" }));
    expect(screen.getByRole("button", { name: "选择本机图片" })).toBeInTheDocument();
    expect(revoke).toHaveBeenCalledWith("blob:test");
  });

  it("replaces a dropped photo and distinguishes no EXIF from invalid data", async () => {
    render(<ExifTool />);
    drop(photo("first.jpg"));
    expect(await screen.findByText("Example Camera")).toBeInTheDocument();
    drop(photo("empty.png", png, "image/png"));
    expect(await screen.findByText("未检测到 EXIF 信息")).toBeInTheDocument();
    expect(screen.getByText(/PNG.*128 × 128/)).toBeInTheDocument();
    expect(screen.queryByText("Example Camera")).not.toBeInTheDocument();
    drop(photo("not-a-photo.jpg", Buffer.from("not a photo")));
    expect(await screen.findByRole("alert")).toHaveTextContent("无法读取");
    drop(photo("one.jpg"), photo("two.jpg"));
    expect(screen.getByRole("alert")).toHaveTextContent("一次选择一张");
  });

  it("ignores a late result from a previous file", async () => {
    render(<ExifTool />);
    let resolve!: (data: ArrayBuffer) => void;
    const first = photo("slow.jpg");
    first.arrayBuffer = vi.fn(() => new Promise<ArrayBuffer>(done => { resolve = done; }));
    drop(first);
    await waitFor(() => expect(first.arrayBuffer).toHaveBeenCalled());
    drop(photo("empty.png", png, "image/png"));
    expect(await screen.findByText("未检测到 EXIF 信息")).toBeInTheDocument();
    await act(async () => resolve(new Uint8Array(jpeg).buffer));
    expect(screen.queryByText("Example Camera")).not.toBeInTheDocument();
    expect(screen.getByText("empty.png")).toBeInTheDocument();
  });
});
