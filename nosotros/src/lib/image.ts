async function render(bmp: ImageBitmap, max: number, quality: number): Promise<Blob> {
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  let b: Blob | null = await new Promise((r) => c.toBlob(r, 'image/webp', quality));
  if (!b || b.type !== 'image/webp') b = await new Promise((r) => c.toBlob(r, 'image/jpeg', quality)); // Safari antiguo
  return b!;
}

export const extOf = (b: Blob) => (b.type === 'image/webp' ? 'webp' : 'jpg');

/** Comprime en el navegador: el plan gratuito no transforma imágenes en el servidor. */
export async function prepareImage(file: File, max = 1600, withThumb = true) {
  const bmp = await createImageBitmap(file);
  const full = await render(bmp, max, 0.8);
  const thumb = withThumb ? await render(bmp, 400, 0.7) : null;
  bmp.close?.();
  return { full, thumb };
}
