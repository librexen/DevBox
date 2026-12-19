import { createReader } from "exifreader/core";
import { avif, heic, jpeg, png, tiff, webp } from "exifreader/formats";
import { exif, gps } from "exifreader/groups";

const reader = createReader({ formats: [jpeg, png, heic, webp, tiff, avif], groups: [exif, gps] });

const labels: Record<string, Record<string, string>> = {
  拍摄信息: {
    DateTimeOriginal: "拍摄时间", OffsetTimeOriginal: "拍摄时区", ExposureTime: "曝光时间",
    FNumber: "光圈", ISOSpeedRatings: "ISO 感光度", ISOSpeed: "ISO 感光度",
    FocalLength: "焦距", FocalLengthIn35mmFilm: "等效焦距", ExposureBiasValue: "曝光补偿",
    ExposureProgram: "曝光程序", ExposureMode: "曝光模式", MeteringMode: "测光模式",
    Flash: "闪光灯", WhiteBalance: "白平衡", ShutterSpeedValue: "快门速度",
    ApertureValue: "光圈值", SceneCaptureType: "场景类型", DigitalZoomRatio: "数码变焦"
  },
  设备与镜头: {
    Make: "相机厂商", Model: "相机型号", LensMake: "镜头厂商", LensModel: "镜头型号",
    LensSpecification: "镜头规格", BodySerialNumber: "机身序列号", LensSerialNumber: "镜头序列号",
    Software: "处理软件"
  },
  地理位置: {
    GPSLatitude: "纬度", GPSLongitude: "经度", GPSAltitude: "海拔", GPSLatitudeRef: "南北纬",
    GPSLongitudeRef: "东西经", GPSAltitudeRef: "海拔基准", GPSTimeStamp: "定位时间",
    GPSDateStamp: "定位日期", GPSImgDirection: "拍摄方向", GPSVersionID: "GPS 版本"
  },
  图像信息: {
    ImageWidth: "图像宽度", ImageLength: "图像高度", PixelXDimension: "像素宽度",
    PixelYDimension: "像素高度", Orientation: "图像方向", ColorSpace: "色彩空间",
    XResolution: "水平分辨率", YResolution: "垂直分辨率", ResolutionUnit: "分辨率单位",
    DateTime: "修改时间", DateTimeDigitized: "数字化时间", Artist: "作者",
    Copyright: "版权", ImageDescription: "图像描述", UserComment: "用户备注",
    ExifVersion: "EXIF 版本", ComponentsConfiguration: "分量配置", YCbCrPositioning: "色度定位"
  }
};

export interface ExifField {
  key: string;
  label: string;
  value: string;
  group: string;
}

export interface PhotoInfo {
  format: string;
  dimensions?: string;
  fields: ExifField[];
}

export async function readPhoto(file: File): Promise<PhotoInfo> {
  const tags = await reader.load(file);
  const meta = tags.exif;
  const width = tags.file?.["Image Width"]?.value ?? tags.png?.["Image Width"]?.value
    ?? tags.riff?.ImageWidth?.value ?? meta?.ImageWidth?.value ?? meta?.PixelXDimension?.value;
  const height = tags.file?.["Image Height"]?.value ?? tags.png?.["Image Height"]?.value
    ?? tags.riff?.ImageHeight?.value ?? meta?.ImageLength?.value ?? meta?.PixelYDimension?.value;

  const values = new Map<string, string>();
  for (const [key, tag] of Object.entries(meta ?? {})) {
    // Offsets are internal to the file. Never serialize raw binary blocks.
    if (key.endsWith("IFD Pointer") || !tag || typeof tag !== "object" || !("description" in tag)) continue;
    const description = tag.description;
    if (typeof description !== "string" && typeof description !== "number") continue;
    let text = String(description).trim();
    if (key === "GPSVersionID" && "value" in tag && Array.isArray(tag.value)) text = tag.value.join(".");
    if (key === "GPSLatitude" && tags.gps?.Latitude !== undefined) text = String(tags.gps.Latitude);
    if (key === "GPSLongitude" && tags.gps?.Longitude !== undefined) text = String(tags.gps.Longitude);
    if (key === "GPSAltitude" && tags.gps?.Altitude !== undefined) text = tags.gps.Altitude + " m";
    if (key === "ExposureTime" && /^\d+(\.\d+|\/\d+)?$/.test(text)) text += " s";
    if (text) values.set(key, text);
  }

  const fields: ExifField[] = [];
  for (const [group, names] of Object.entries(labels)) {
    for (const [key, label] of Object.entries(names)) {
      const value = values.get(key);
      if (value) fields.push({ group, key, label, value });
      values.delete(key);
    }
  }
  for (const [key, value] of values) {
    fields.push({ group: key.startsWith("GPS") ? "地理位置" : "其他信息", key, label: key, value });
  }

  return {
    format: tags.file?.FileType?.description ?? "图片",
    dimensions: width && height ? `${width} × ${height}` : undefined,
    fields
  };
}
