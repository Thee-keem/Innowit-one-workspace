import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { bootstrap } from './bootstrap';

// Bootstrap the application (sets up Tauri event listeners, API client)
bootstrap().catch(console.error);

createRoot(document.getElementById('root')!).render(<App />);
