import { BrowserRouter } from 'react-router-dom';
import { AuthGate } from '@/app/auth';
import { Toaster } from '@/app/toast';
import { AppRoutes } from '@/app/AppRoutes';

function App() {
  return (
    <BrowserRouter>
      <AuthGate>
        <AppRoutes />
      </AuthGate>
      <Toaster />
    </BrowserRouter>
  );
}

export default App;
