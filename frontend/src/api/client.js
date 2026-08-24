import axios from 'axios';

const baseURL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

const client = axios.create({ baseURL });

client.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

client.interceptors.response.use(
  (res) => res,
  (err) => {
    const message = err?.response?.data?.error?.message || err.message || 'Something went wrong';
    return Promise.reject(Object.assign(new Error(message), { original: err, status: err?.response?.status }));
  }
);

export default client;
