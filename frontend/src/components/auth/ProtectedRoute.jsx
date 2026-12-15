import React from 'react';
import { Outlet } from 'react-router-dom';
import NotFoundPage from '../../pages/NotFoundPage';

export function ProtectedRoute({ allowedRoles = [] }) {
  const token = localStorage.getItem('access_token');
  const storedUser = localStorage.getItem('user');

  if (!token || !storedUser) {
    return <NotFoundPage />;
  }

  let user = null;
  try {
    user = JSON.parse(storedUser);
  } catch (e) {
    return <NotFoundPage />;
  }

  if (allowedRoles.length > 0) {
    const isStaffOrAdmin = user.is_staff || user.is_superuser || user.role === 'ADMIN';
    const hasRole = allowedRoles.includes(user.role) || (allowedRoles.includes('ADMIN') && isStaffOrAdmin);

    if (!hasRole) {
      return <NotFoundPage />;
    }
  }

  return <Outlet />;
}
