import { studio } from '../../../data';

import '../css/map.css';

function Map() {
  const {
    address, city, country, mapEmbedUrl, name,
  } = studio;

  return (
    <section className="map" aria-labelledby="contact-map">
      <h2 className="heading-sm map__title" id="contact-map">Mapa</h2>
      <iframe
        className="map__iframe"
        title={`Mapa de ${name}`}
        key="google-map"
        src={mapEmbedUrl}
        width={600}
        height={450}
        allowFullScreen=""
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
      />
      <p className="text-sm map__direction">
        <span>{address}</span>
        <span>
          {city}
          {city && country ? ' - ' : ''}
          {country}
        </span>
      </p>
    </section>
  );
}

export default Map;
