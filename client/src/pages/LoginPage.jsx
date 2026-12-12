import { loginSchema } from '@fairshare/shared/schemas';
import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { useLogin } from '../api/auth.js';
import { AuthLayout } from '../components/AuthLayout.jsx';
import { Button } from '../components/Button.jsx';
import { TextField } from '../components/TextField.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { destinationAfterSignIn } from '../lib/destinations.js';
import { useFormSubmission } from '../lib/useFormSubmission.js';

export function LoginPage() {
  const { user } = useAuth();
  const location = useLocation();
  const login = useLogin();
  const { errors, submit } = useFormSubmission(loginSchema, login);
  const [values, setValues] = useState({ email: '', password: '' });

  // A successful sign-in stores the user in the session query, which re-renders this page
  // into the redirect below.
  if (user !== null) {
    return <Navigate to={destinationAfterSignIn(location)} replace />;
  }

  function handleChange(event) {
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  function handleSubmit(event) {
    event.preventDefault();
    submit(values);
  }

  return (
    <AuthLayout
      title="Sign in"
      footer={
        <>
          New to FairShare?{' '}
          <Link
            to="/register"
            state={location.state}
            className="font-medium text-teal-700 hover:underline"
          >
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          value={values.email}
          onChange={handleChange}
          error={errors.email}
          autoFocus
        />
        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          value={values.password}
          onChange={handleChange}
          error={errors.password}
        />
        <Button
          type="submit"
          isPending={login.isPending}
          pendingLabel="Signing in"
          className="w-full"
        >
          Sign in
        </Button>
      </form>
    </AuthLayout>
  );
}
