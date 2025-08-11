import React, { createContext, useContext, useState, useEffect } from 'react';
import axios from 'axios';

// Create the authentication context
const AuthContext = createContext();

// Custom hook to use the auth context
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

// AuthProvider component that wraps the app and provides authentication state
export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  // Initialize auth state from localStorage on component mount
  useEffect(() => {
    const initializeAuth = () => {
      try {
        const storedToken = localStorage.getItem('chess_auth_token');
        const storedUser = localStorage.getItem('chess_user_data');

        if (storedToken && storedUser) {
          const parsedUser = JSON.parse(storedUser);
          setToken(storedToken);
          setUser(parsedUser);
          
          // Set axios default authorization header
          axios.defaults.headers.common['Authorization'] = `Bearer ${storedToken}`;
        }
      } catch (error) {
        console.error('Error initializing auth state:', error);
        // Clear invalid data
        localStorage.removeItem('chess_auth_token');
        localStorage.removeItem('chess_user_data');
      } finally {
        setLoading(false);
      }
    };

    initializeAuth();
  }, []);

  // Login function - stores token and user data
  const login = (authToken, userData) => {
    try {
      setToken(authToken);
      setUser(userData);
      
      // Store in localStorage for persistence
      localStorage.setItem('chess_auth_token', authToken);
      localStorage.setItem('chess_user_data', JSON.stringify(userData));
      
      // Set axios default authorization header
      axios.defaults.headers.common['Authorization'] = `Bearer ${authToken}`;
      
      return true;
    } catch (error) {
      console.error('Error during login:', error);
      return false;
    }
  };

  // Logout function - clears all auth data
  const logout = () => {
    try {
      setToken(null);
      setUser(null);
      
      // Remove from localStorage
      localStorage.removeItem('chess_auth_token');
      localStorage.removeItem('chess_user_data');
      
      // Remove axios default authorization header
      delete axios.defaults.headers.common['Authorization'];
      
      return true;
    } catch (error) {
      console.error('Error during logout:', error);
      return false;
    }
  };

  // Check if user is authenticated
  const isAuthenticated = () => {
    return !!(token && user);
  };

  // Verify token validity (can be called to check if token is still valid)
  const verifyToken = async () => {
    if (!token) {
      return false;
    }

    try {
      const response = await axios.get('/api/auth/profile');
      if (response.data && response.data.user) {
        // Update user data if token is valid
        setUser(response.data.user);
        localStorage.setItem('chess_user_data', JSON.stringify(response.data.user));
        return true;
      }
    } catch (error) {
      console.error('Token verification failed:', error);
      // Token is invalid, logout user
      logout();
      return false;
    }
    
    return false;
  };

  // Update user data (for profile updates)
  const updateUser = (updatedUserData) => {
    try {
      setUser(updatedUserData);
      localStorage.setItem('chess_user_data', JSON.stringify(updatedUserData));
      return true;
    } catch (error) {
      console.error('Error updating user data:', error);
      return false;
    }
  };

  // Context value object
  const value = {
    user,
    token,
    loading,
    login,
    logout,
    isAuthenticated,
    verifyToken,
    updateUser
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export default AuthContext;