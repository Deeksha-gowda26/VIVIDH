import React, { createContext, useState, useContext, useEffect } from 'react';

const CartContext = createContext();

export function CartProvider({ children }) {
  // Keep the cart and address in the browser so a page refresh doesn't empty the cart
  const [cartItems, setCartItems] = useState(() => {
    try { return JSON.parse(localStorage.getItem('cartItems')) || []; } catch { return []; }
  });
  const [address, setAddress] = useState(() => {
    try { return JSON.parse(localStorage.getItem('cartAddress')) || null; } catch { return null; }
  });

  useEffect(() => {
    try { localStorage.setItem('cartItems', JSON.stringify(cartItems)); } catch { /* storage full */ }
  }, [cartItems]);

  useEffect(() => {
    try { localStorage.setItem('cartAddress', JSON.stringify(address)); } catch { /* storage full */ }
  }, [address]);

  // Returns false when there is no more stock (seller products have a "stock" number)
  const addToCart = (product) => {
    const existingItem = cartItems.find((item) => item.id === product.id);
    const inCart = existingItem ? existingItem.quantity : 0;
    if (typeof product.stock === 'number' && inCart + 1 > product.stock) {
      return false;
    }
    setCartItems((prevItems) => {
      const existing = prevItems.find((item) => item.id === product.id);
      if (existing) {
        return prevItems.map((item) =>
          item.id === product.id ? { ...item, quantity: item.quantity + 1, stock: product.stock } : item
        );
      }
      return [...prevItems, { ...product, quantity: 1 }];
    });
    return true;
  };

  const removeFromCart = (id) => {
    setCartItems((prevItems) => prevItems.filter((item) => item.id !== id));
  };

  const updateQuantity = (id, quantity) => {
    if (quantity <= 0) {
      removeFromCart(id);
      return;
    }
    setCartItems((prevItems) =>
      prevItems.map((item) => {
        if (item.id !== id) return item;
        const max = typeof item.stock === 'number' ? item.stock : Infinity;
        return { ...item, quantity: Math.min(quantity, max) };
      })
    );
  };

  const clearCart = () => {
    setCartItems([]);
  };

  const saveAddress = (shippingAddress) => {
    setAddress(shippingAddress);
  };

  const cartTotal = cartItems.reduce((total, item) => {
    // Price from dummy data is string e.g., "12,500". Remove commas and parse.
    const price = parseFloat(String(item.price).replace(/,/g, '')) || 0;
    return total + price * item.quantity;
  }, 0);

  const cartCount = cartItems.reduce((count, item) => count + item.quantity, 0);

  return (
    <CartContext.Provider value={{ cartItems, address, addToCart, removeFromCart, updateQuantity, clearCart, saveAddress, cartTotal, cartCount }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  return useContext(CartContext);
}
