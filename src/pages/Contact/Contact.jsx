import { Page } from '../../components';
import { useContent } from '../../features/catalog/composition/ContentProvider';
import Info from './components/Info';
import Map from './components/Map';

import './css/contact.css';

export default function Contact() {
  const { studio } = useContent();

  return (
    <Page title="Contacto" lead={`Escríbenos o visítanos en ${studio.name}.`} className="contact">
      <div className="contact__layout">
        <Info />
        <Map />
      </div>
    </Page>
  );
}
