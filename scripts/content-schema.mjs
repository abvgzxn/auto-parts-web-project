export const CONTENT_VALIDATOR_VERSION = "2.0.0";

export const BANNER_FILES = [
  "banner.json",
  "wiper-blades.json",
  "bulk-motor-oil.json",
  "winter-fluid.json",
];

export const BANNER_KEYS = [
  "title",
  "description",
  "desktopImage",
  "mobileImage",
  "imageAlt",
];

export const IMAGE_LIMITS = {
  maxCount: 8,
  maxFileBytes: 5 * 1024 * 1024,
  maxTotalBytes: 8 * 1024 * 1024,
  minWidth: 100,
  minHeight: 100,
  maxWidth: 3000,
  maxHeight: 3000,
  maxPixels: 4_000_000,
};

export const PAYLOAD_LIMITS = {
  maxFiles: 64,
  maxDepth: 6,
  maxBytes: 16 * 1024 * 1024,
};

export const BANNER_LIMITS = {
  title: [5, 120],
  description: [20, 300],
  imageAlt: [5, 160],
};

export function isAllowedImagePath(value) {
  return /^\/images\/hero\/[A-Za-z0-9][A-Za-z0-9._-]{0,127}\.(?:png|jpe?g|webp)$/i.test(value);
}

export function imageFileName(publicPath) {
  return publicPath.slice("/images/hero/".length);
}
