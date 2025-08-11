import React, { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import './ProtectedRoute.css';

const ProtectedRoute = ({ children, redirectTo = '/auth' }) => {
  const { isAuthenticated, verifyToken, loading } = useAuth();
  const [isVerifying, setIsVerifying] = useState(true);
  const location = useLocation();

  useEffect(() => {
    const checkAuthentication = async () => {
      if (isAuthenticated()) {
        // If user appears to be authenticated, verify the token
        try {
          await verifyToken();
        } catch (error) {
          console.error('Token verification failed:', error);
        }
      }
      setIsVerifying(false);
    };

    // Only verify if not already loading from AuthProvider
    if (!loading) {
      checkAuthentication();
    } else {
      setIsVerifying(false);
    }
  }, [isAuthenticated, verifyToken, loading]);

  // Show loading spinner while checking authentication
  if (loading || isVerifying) {
    return (
      <div className="protected-route-loading">
        <div className="loading-spinner">
          <div className="spinner"></div>
          <p>Verifying authentication...</p>
        </div>
      </div>
    );
  }

  // If not authenticated, redirect to auth page with return URL
  if (!isAuthenticated()) {
    return (
      <Navigate 
        to={redirectTo} 
        state={{ from: location }} 
        replace 
      />
    );
  }

  // If authenticated, render the protected content
  return children;
};

export default ProtectedRoute;