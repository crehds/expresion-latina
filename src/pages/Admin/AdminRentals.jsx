import RentalsWorkspace from '../../features/rentals/ui/RentalsWorkspace';

/**
 * The layout route of the rentals pages (Calendario, Lista, Tarifas): their data,
 * read once, and the panels they open. The page of the address is its child route.
 */
export default function AdminRentals() {
  return <RentalsWorkspace />;
}
