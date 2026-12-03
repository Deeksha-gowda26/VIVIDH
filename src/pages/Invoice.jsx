import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Printer, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const API = 'http://localhost:5000/api';

const toNumber = (v) => Number(String(v ?? 0).replace(/,/g, '')) || 0;
const rupees = (v) => '₹' + toNumber(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const PAYMENT_LABELS = {
  upi: 'UPI', card: 'Credit / Debit Card', netbanking: 'Net Banking', cod: 'Cash on Delivery'
};

export default function Invoice() {
  const { orderId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    // Admin uses the admin API, customers use their own (needs their login token)
    const url = user.role === 'admin' ? `${API}/admin/orders/${orderId}` : `${API}/orders/${orderId}`;
    fetch(url, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } })
      .then(res => res.json())
      .then(res => (res.success ? setData(res) : setError(res.message || 'Could not load invoice')))
      .catch(() => setError('Could not reach the server. Is node server.js running?'));
  }, [orderId, user]);

  if (!user) return <div className="container" style={{ padding: '4rem', textAlign: 'center' }}><h3>Please log in to see this invoice.</h3></div>;
  if (error) return <div className="container" style={{ padding: '4rem', textAlign: 'center' }}><h3>{error}</h3></div>;
  if (!data) return <div className="container" style={{ padding: '4rem', textAlign: 'center' }}><h3>Loading invoice...</h3></div>;

  const { order, customer } = data;
  const address = order.address || {};
  const items = order.items || [];
  const total = toNumber(order.total);

  const cell = { padding: '0.75rem', borderBottom: '1px solid #e5e7eb', textAlign: 'left' };
  const right = { ...cell, textAlign: 'right' };

  return (
    <div className="container" style={{ maxWidth: '850px', margin: '2rem auto', padding: '0 1rem' }}>
      {/* Hide the website menu, footer and effects when printing */}
      <style>{`
        @media print {
          nav, footer, canvas, .no-print { display: none !important; }
          body { background: white !important; }
          .invoice-sheet { box-shadow: none !important; border: none !important; margin: 0 !important; }
        }
      `}</style>

      <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
        <button className="btn btn-secondary" onClick={() => navigate(-1)} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <ArrowLeft size={18} /> Back
        </button>
        <button className="btn btn-primary" onClick={() => window.print()} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <Printer size={18} /> Print / Save as PDF
        </button>
      </div>

      <div className="invoice-sheet" style={{ background: 'white', borderRadius: '12px', boxShadow: '0 10px 30px rgba(0,0,0,0.08)', padding: '2.5rem', color: '#111827' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', borderBottom: '2px solid #111827', paddingBottom: '1rem', marginBottom: '1.5rem' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '2rem' }}>Vividh</h1>
            <p style={{ margin: '0.25rem 0 0', color: '#6b7280' }}>Local Artisan Digital Marketplace</p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <h2 style={{ margin: 0, letterSpacing: '2px' }}>INVOICE</h2>
            <p style={{ margin: '0.25rem 0 0' }}><b>No:</b> INV-{order.id.replace('ORD-', '')}</p>
            <p style={{ margin: 0 }}><b>Order:</b> {order.id}</p>
            <p style={{ margin: 0 }}><b>Date:</b> {new Date(order.date).toLocaleDateString('en-IN')}</p>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1.5rem', marginBottom: '1.5rem' }}>
          <div>
            <p style={{ margin: '0 0 0.25rem', color: '#6b7280', fontSize: '0.85rem', textTransform: 'uppercase' }}>Bill / Ship To</p>
            <p style={{ margin: 0, fontWeight: 700 }}>{customer?.name || 'Customer'}</p>
            {address.addressLine && <p style={{ margin: 0 }}>{address.addressLine}</p>}
            <p style={{ margin: 0 }}>{[address.city, address.zipcode].filter(Boolean).join(' - ')}</p>
            {customer?.phone && <p style={{ margin: 0 }}>Phone: {customer.phone}</p>}
            {customer?.email && <p style={{ margin: 0 }}>{customer.email}</p>}
          </div>
          <div style={{ textAlign: 'right' }}>
            <p style={{ margin: '0 0 0.25rem', color: '#6b7280', fontSize: '0.85rem', textTransform: 'uppercase' }}>Payment</p>
            <p style={{ margin: 0 }}>{PAYMENT_LABELS[order.paymentMethod] || order.paymentMethod || '-'}</p>
            <p style={{ margin: '0.5rem 0 0', color: '#6b7280', fontSize: '0.85rem', textTransform: 'uppercase' }}>Status</p>
            <p style={{ margin: 0, textTransform: 'capitalize', fontWeight: 700 }}>{order.status}</p>
          </div>
        </div>

        <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '1.5rem' }}>
          <thead>
            <tr style={{ background: '#f3f4f6' }}>
              <th style={cell}>#</th>
              <th style={cell}>Item</th>
              <th style={cell}>Seller</th>
              <th style={right}>Qty</th>
              <th style={right}>Price</th>
              <th style={right}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, i) => {
              const qty = Number(item.quantity) || 1;
              const price = toNumber(item.price);
              return (
                <tr key={i}>
                  <td style={cell}>{i + 1}</td>
                  <td style={cell}>{item.title || item.name}</td>
                  <td style={cell}>{item.artisan || '-'}</td>
                  <td style={right}>{qty}</td>
                  <td style={right}>{rupees(price)}</td>
                  <td style={right}>{rupees(price * qty)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <table style={{ minWidth: '260px', borderCollapse: 'collapse' }}>
            <tbody>
              <tr><td style={{ padding: '0.4rem 0.75rem' }}>Subtotal</td><td style={{ padding: '0.4rem 0.75rem', textAlign: 'right' }}>{rupees(total)}</td></tr>
              <tr><td style={{ padding: '0.4rem 0.75rem' }}>Shipping</td><td style={{ padding: '0.4rem 0.75rem', textAlign: 'right' }}>{rupees(0)}</td></tr>
              <tr style={{ borderTop: '2px solid #111827', fontWeight: 700, fontSize: '1.15rem' }}>
                <td style={{ padding: '0.6rem 0.75rem' }}>Total</td><td style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>{rupees(total)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <p style={{ marginTop: '2.5rem', color: '#6b7280', fontSize: '0.85rem', textAlign: 'center' }}>
          Thank you for supporting local artisans. This is a computer-generated invoice and does not need a signature.
        </p>
      </div>
    </div>
  );
}
