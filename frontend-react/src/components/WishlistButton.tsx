import { useState } from 'react'

interface WishlistButtonProps {
  productId: number
  isInWishlist: boolean
  onToggle: (productId: number) => void
}

export function WishlistButton({ productId, isInWishlist, onToggle }: WishlistButtonProps) {
  const [isAnimating, setIsAnimating] = useState(false)

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    
    setIsAnimating(true)
    onToggle(productId)
    
    // Réinitialiser l'animation après un délai
    setTimeout(() => setIsAnimating(false), 300)
  }

  return (
    <button
      type="button"
      className={`wishlist-btn ${isInWishlist ? 'active' : ''} ${isAnimating ? 'animating' : ''}`}
      onClick={handleClick}
      aria-label={isInWishlist ? 'Retirer des favoris' : 'Ajouter aux favoris'}
      title={isInWishlist ? 'Retirer des favoris' : 'Ajouter aux favoris'}
    >
      <span className="wishlist-icon">
        {isInWishlist ? '❤️' : '🤍'}
      </span>
      
      <style>{`
        .wishlist-btn {
          position: absolute;
          top: 10px;
          right: 10px;
          width: 36px;
          height: 36px;
          border-radius: 50%;
          background: white;
          border: none;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 18px;
          z-index: 5;
          transition: all 0.2s ease;
          padding: 0;
        }

        .wishlist-btn:hover {
          transform: scale(1.1);
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.15);
        }

        .wishlist-btn.active {
          background: #fee2e2;
        }

        .wishlist-btn.animating {
          animation: heartBeat 0.3s ease;
        }

        @keyframes heartBeat {
          0% { transform: scale(1); }
          25% { transform: scale(1.2); }
          50% { transform: scale(0.9); }
          75% { transform: scale(1.1); }
          100% { transform: scale(1); }
        }

        .wishlist-icon {
          display: block;
          line-height: 1;
        }

        @media (max-width: 640px) {
          .wishlist-btn {
            width: 32px;
            height: 32px;
            font-size: 16px;
            top: 8px;
            right: 8px;
          }
        }
      `}</style>
    </button>
  )
}