import {createRoot} from 'react-dom/client';
import {App} from '../../../plugins/webdeck/ui/App';
import '../../../plugins/webdeck/ui/style.css';
createRoot(document.getElementById('root')!).render(<div className="webdeck-ui-root"><App/></div>);
