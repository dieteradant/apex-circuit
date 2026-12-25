import '@fontsource-variable/archivo/wdth.css';
import './ui/style.css';
import './ui/hud.css';
import { App } from './ui/app';
import { home, installQuickSettings, welcome } from './ui/screens/home';

const app = new App(document.getElementById('app')!, home, welcome); installQuickSettings(app);
if (import.meta.env.DEV) Object.assign(window, { app });
