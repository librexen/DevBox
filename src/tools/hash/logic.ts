import CryptoJS from "crypto-js";

export interface HashResult {
  md5: string;
  sha1: string;
  sha256: string;
  sha512: string;
}

export function hashText(input: string): HashResult {
  return {
    md5: CryptoJS.MD5(input).toString(CryptoJS.enc.Hex),
    sha1: CryptoJS.SHA1(input).toString(CryptoJS.enc.Hex),
    sha256: CryptoJS.SHA256(input).toString(CryptoJS.enc.Hex),
    sha512: CryptoJS.SHA512(input).toString(CryptoJS.enc.Hex)
  };
}
