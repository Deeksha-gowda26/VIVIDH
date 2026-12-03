import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { MapPin, ShieldCheck, Heart, ShoppingBag, Check } from 'lucide-react';
import { dummyProducts } from '../data/products';
import { useCart } from '../context/CartContext';

export default function ProductDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToCart } = useCart();
  const sampleProduct = dummyProducts.find(p => String(p.id) === id);
  const [sellerProduct, setSellerProduct] = useState(null);
  const [loading, setLoading] = useState(!sampleProduct);
  const [added, setAdded] = useState(false);
  const [stockMsg, setStockMsg] = useState('');

  // Not one of the sample products -> load the seller's product from the server
  useEffect(() => {
    if (sampleProduct) return;
    fetch(`http://localhost:5000/api/products/${id}`)
      .then(res => res.json())
      .then(data => { if (data.success) setSellerProduct(data.product); })
      .catch(err => console.error('Could not load product:', err))
      .finally(() => setLoading(false));
  }, [id, sampleProduct]);

  const product = sampleProduct || sellerProduct;

  if (loading) return <h2>Loading...</h2>;
  if (!product) return <h2>Product not found</h2>;

  return (
    <div className="container animate-fade-up" style={{ maxWidth: '1000px', marginTop: '2rem' }}>
      <Link to="/" className="stagger-1" style={{ color: 'var(--color-primary)', display: 'inline-block', margin: '0 0 2rem 1rem', fontWeight: 600 }}>
        &larr; Back to Marketplace
      </Link>
      
      <div className="glass-panel stagger-2 animate-fade-up" style={{ display: 'flex', flexWrap: 'wrap', gap: '4rem', padding: '3rem', margin: '1rem', borderRadius: 'var(--radius-lg)' }}>
        
        <div style={{ flex: '1 1 400px', borderRadius: 'var(--radius-md)' }}>
          <img 
            src={product.image} 
            alt={product.title} 
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', borderRadius: 'var(--radius-md)', boxShadow: '0 30px 60px rgba(0,0,0,0.3)' }}
          />
        </div>

        <div style={{ flex: '1 1 400px', display: 'flex', flexDirection: 'column', position: 'relative', zIndex: 1 }}>
          <div className="flex items-center justify-between" style={{ marginBottom: '1rem' }}>
            <span style={{ 
              backgroundColor: 'var(--color-accent)', 
              color: 'var(--color-text-dark)', 
              padding: '0.25rem 0.75rem', 
              borderRadius: 'var(--radius-full)', 
              fontSize: '0.8rem', 
              fontWeight: 700 
            }}>
              Authentic Craft
            </span>
            <button className="btn-icon-only">
              <Heart size={24} color="var(--color-text-muted)" />
            </button>
          </div>
          
          <h1 style={{ fontSize: '2.5rem', marginBottom: '1rem' }}>{product.title}</h1>
          
          <div className="flex items-center gap-2 text-muted" style={{ marginBottom: '2rem', fontSize: '1.1rem' }}>
            <MapPin size={20} color="var(--color-secondary)" />
            <span>Crafted by <strong>{product.artisan}</strong> in {product.location}</span>
          </div>

          <p style={{ fontSize: '1.1rem', lineHeight: 1.8, marginBottom: '2rem', color: 'var(--color-text-dark)' }}>
            {product.description}
          </p>

          <div style={{ 
            marginTop: 'auto', 
            borderTop: '1px solid rgba(0,0,0,0.1)', 
            paddingTop: '2rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1rem'
          }}>
            <div>
              <p className="text-muted" style={{ margin: 0 }}>Price</p>
              <h2 style={{ fontSize: '2.5rem', margin: 0, color: 'var(--color-primary)' }}>
                ₹{product.price}
              </h2>
              {typeof product.stock === 'number' && (
                <p style={{ margin: '0.25rem 0 0', fontWeight: 600, color: product.stock === 0 ? '#dc2626' : product.stock <= 5 ? '#d97706' : '#16a34a' }}>
                  {product.stock === 0 ? 'Out of stock' : product.stock <= 5 ? `Only ${product.stock} left` : 'In stock'}
                </p>
              )}
            </div>
            
            <div style={{ display: 'flex', gap: '1rem' }}>
              <button 
                className="btn btn-secondary" 
                style={{ fontSize: '1.1rem', padding: '1rem 1.5rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}
                disabled={product.stock === 0}
                onClick={() => {
                  if (!addToCart(product)) {
                    setStockMsg(`Only ${product.stock} available - all are already in your cart.`);
                    return;
                  }
                  setStockMsg('');
                  setAdded(true);
                  setTimeout(() => setAdded(false), 2000);
                }}
              >
                {added ? <Check size={20} /> : <ShoppingBag size={20} />}
                {added ? 'Added to cart' : 'Add to Cart'}
              </button>
              <button 
                className="btn btn-primary" 
                style={{ fontSize: '1.1rem', padding: '1rem 2rem' }}
                disabled={product.stock === 0}
                onClick={() => {
                  addToCart(product);
                  navigate('/cart');
                }}
              >
                Buy Now
              </button>
            </div>
            {stockMsg && <p style={{ width: '100%', color: '#d97706', margin: 0, fontWeight: 600 }}>{stockMsg}</p>}
          </div>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '1.5rem', color: 'var(--color-success)', fontSize: '0.9rem' }}>
            <ShieldCheck size={18} />
            Genuine product. 100% money goes to the artisan.
          </div>

        </div>
      </div>
    </div>
  );
}
