import axios from 'axios';

// One axios instance for every call to the Spring Boot API (port 8080).
// The login token is added to every request after sign-in.
const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8080',
  timeout: 60000, // the Claude call can take a while
});

client.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export default client;
