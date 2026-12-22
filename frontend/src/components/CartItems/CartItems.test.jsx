import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ShopContext } from '../../context/ShopContext';
import CartItems from './CartItems';

jest.mock('react-router-dom', () => ({
  useNavigate: () => jest.fn(),
}), { virtual: true });

const createContextValue = (overrides = {}) => ({
  all_products: [{ id: 1, name: 'Linen shirt', image: '/linen.jpg', new_price: 190, old_price: 250 }],
  cartItems: { '1_default': 1 },
  productsError: '',
  productsLoading: false,
  loadProducts: jest.fn(),
  loadStoreSettings: jest.fn(),
  addToCart: jest.fn().mockResolvedValue(undefined),
  removeFromToCart: jest.fn().mockResolvedValue(undefined),
  deleteFromCart: jest.fn().mockResolvedValue(undefined),
  getCartPricing: () => ({
    subtotal: 250,
    productDiscount: 60,
    discountedSubtotal: 190,
    orderDiscountPercent: 0,
    orderDiscountAmount: 0,
    shippingFee: 0,
    totalPrice: 190,
  }),
  storeSettingsLoading: false,
  storeSettingsError: '',
  ...overrides,
});

test('quantity buttons run the cart action without throwing', async () => {
  const addToCart = jest.fn().mockResolvedValue(undefined);
  const contextValue = createContextValue({ addToCart });

  render(
    <ShopContext.Provider value={contextValue}>
      <CartItems />
    </ShopContext.Provider>
  );

  fireEvent.click(screen.getByRole('button', { name: 'Increase Linen shirt quantity' }));

  await waitFor(() => {
    expect(addToCart).toHaveBeenCalledWith(1, 'default');
  });
});
