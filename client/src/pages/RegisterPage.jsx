import { registerSchema } from '@fairshare/shared/schemas';
import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { useRegister } from '../api/auth.js';
import { AuthLayout } from '../components/AuthLayout.jsx';
import { Button } from '../components/Button.jsx';
import { TextField } from '../components/TextField.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { destinationAfterSignIn } from '../lib/destinations.js';
import { useFormSubmission } from '../lib/useFormSubmission.js';

export function RegisterPage() {
  const { user } = useAuth();
  const location = useLocation();
  const register = useRegister();
  const { errors, submit } = useFormSubmission(registerSchema, register);
  const [values, setValues] = useState({ name: '', email: '', password: '' });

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
      title="Create your account"
      footer={
        <>
          Already have an account?{' '}
          <Link
            to="/login"
            state={location.state}
            className="font-medium text-teal-700 hover:underline"
          >
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <TextField
          label="Name"
          name="name"
          autoComplete="name"
          value={values.name}
          onChange={handleChange}
          error={errors.name}
          autoFocus
        />
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          value={values.email}
          onChange={handleChange}
          error={errors.email}
        />
        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters."
          value={values.password}
          onChange={handleChange}
          error={errors.password}
        />
        <Button
          type="submit"
          isPending={register.isPending}
          pendingLabel="Creating your account"
          className="w-full"
        >
          Create account
        </Button>
      </form>
    </AuthLayout>
  );
}
