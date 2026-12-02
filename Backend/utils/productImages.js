function parseProductImages(raw) {
  if (Array.isArray(raw)) return raw.filter((image) => typeof image === "string" && image);
  if (typeof raw !== "string" || !raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.filter((image) => typeof image === "string" && image);
    if (typeof parsed === "string") return parsed ? [parsed] : [];
    if (parsed === null) return [];
  } catch {
    // Legacy products store a single unquoted filename or URL.
  }
  return [raw];
}

function withProductImages(product) {
  const images = parseProductImages(product.image);
  return { ...product, image: images[0] ?? null, images };
}

function hasProductImages(product) {
  return parseProductImages(product.image).length > 0;
}

function withPrimaryProductImage(row) {
  return { ...row, product_image: parseProductImages(row.product_image)[0] ?? null };
}

module.exports = { parseProductImages, hasProductImages, withProductImages, withPrimaryProductImage };
