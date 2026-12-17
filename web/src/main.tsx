import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

const container = document.getElementById('root');
if (container) {
  // 不使用 StrictMode：避免开发模式下启动请求与轮询被重复触发。
  createRoot(container).render(<App />);
}
