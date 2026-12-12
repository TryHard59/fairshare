import { Navigate, Outlet, createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { AppShell } from './components/AppShell.jsx';
import { RequireAuth } from './components/RequireAuth.jsx';
import { Toaster } from './components/Toaster.jsx';
import { HOME_PATH } from './lib/destinations.js';
import { GroupPage } from './pages/GroupPage.jsx';
import { GroupsPage } from './pages/GroupsPage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { RouteErrorPage } from './pages/RouteErrorPage.jsx';

const router = createBrowserRouter([
  {
    element: <Outlet />,
    errorElement: <RouteErrorPage />,
    children: [
      { path: '/', element: <Navigate to={HOME_PATH} replace /> },
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <AppShell />,
            children: [
              { path: '/groups', element: <GroupsPage /> },
              { path: '/groups/:groupId', element: <GroupPage /> },
            ],
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

export function App() {
  return (
    <>
      <RouterProvider router={router} />
      <Toaster />
    </>
  );
}
