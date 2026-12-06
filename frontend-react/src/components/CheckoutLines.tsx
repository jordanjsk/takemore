import { useEffect, useState } from 'react'
import type { CheckoutLine } from '../types/order'
import { useFormatMoney } from '../hooks/useShopSettings'
import { getProductImageUrl, PLACEHOLDER_IMAGE } from '../utils/image'

function LineImage({ image, name }: { image: string | null; name: string }) {
  const [src, setSrc] = useState(() => getProductImageUrl(image))

  useEffect(() => {
    setSrc(getProductImageUrl(image))
  }, [image])

  return (
    <img
      src={src}
      alt={name}
      onError={() => {
        setSrc((current) => (current === PLACEHOLDER_IMAGE ? current : PLACEHOLDER_IMAGE))
      }}
    />
  )
}

export function CheckoutLines({ lines }: { lines: readonly CheckoutLine[] }) {
  const formatMoney = useFormatMoney()
  return (
    <div className="cart-items">
      {lines.map((line) => (
        <div key={line.id} className="cart-item checkout-line">
          <div className="cart-item-image">
            <LineImage image={line.image} name={line.name} />
          </div>
          <div className="cart-item-details">
            <h4 className="cart-item-name">{line.name}</h4>
            <p className="checkout-line-meta">Prix unitaire : {formatMoney(line.price)}</p>
            <p className="checkout-line-meta">Quantité : {line.quantity}</p>
          </div>
          <p className="cart-item-total">
            Sous-total
            <br />
            {formatMoney(line.price * line.quantity)}
          </p>
        </div>
      ))}
    </div>
  )
}
