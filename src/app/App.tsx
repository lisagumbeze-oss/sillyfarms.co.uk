import { BrowserRouter } from 'react-router-dom';
import { AdminAuthProvider } from '../features/admin/AdminAuthContext.tsx';
import { CartProvider } from '../features/cart/CartContext.tsx';
import { StoreConfigProvider } from '../hooks/useStoreConfig.tsx';
import { AppRouter } from './router.tsx';

export default function App() {
  return (
    <BrowserRouter>
      <StoreConfigProvider>
        <AdminAuthProvider>
          <CartProvider>
            <AppRouter />
          </CartProvider>
        </AdminAuthProvider>
      </StoreConfigProvider>
    </BrowserRouter>
  );
}
