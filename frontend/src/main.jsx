import { createRoot } from 'react-dom/client';
import Shop from './Shop.jsx';
import Admin from './Admin.jsx';
import './style.css';

const Page = window.location.pathname.startsWith('/admin') ? Admin : Shop;
createRoot(document.getElementById('root')).render(<Page />);
