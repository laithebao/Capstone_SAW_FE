import { useState } from 'react'
import produceImage from '@/assets/images/home-produce.png'
import { supplierAssetUrl } from '@/features/supplier/supplierFiles'

export default function LotImage({ imageUrl, name, lazy = false }: { imageUrl?: string | null; name: string; lazy?: boolean }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const uploadedUrl = imageUrl ? supplierAssetUrl(imageUrl) : null
  const uploaded = Boolean(uploadedUrl && uploadedUrl !== failedUrl)
  return <>
    <img src={uploaded ? uploadedUrl! : produceImage} alt={uploaded ? `Ảnh lô ${name}` : `Ảnh minh họa ${name}`}
      loading={lazy ? 'lazy' : undefined} onError={uploaded ? () => setFailedUrl(uploadedUrl) : undefined} />
    {!uploaded && <span className="dist-image-disclaimer">Ảnh minh họa</span>}
  </>
}
