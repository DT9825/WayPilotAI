import {createRoot} from 'react-dom/client'
import {App} from './App'
import {MobileCard} from './Cards'
import './style.css'
const [,route,token]=location.pathname.split('/')
createRoot(document.getElementById('root')!).render(['task','guest'].includes(route)?<MobileCard token={token||''} task={route==='task'}/>:<App/>)
import './responsive.css'
import './landing.css'
import './workspace.css'
import './workbench.css'
import './map.css'
