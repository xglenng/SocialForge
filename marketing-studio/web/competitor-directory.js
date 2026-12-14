const directory = [
  ['Booking Pro AI', 'bookingpro.ai'],
  ['Booksy', 'booksy.com'],
  ['Evaa (Double A)', 'evaavoice.com'],
  ['Fresha', 'fresha.com'],
  ['GlossGenius', 'glossgenius.com'],
  ['Mako', 'trymako.ai', 'TryMako'],
  ['Mindbody', 'mindbodyonline.com'],
  ['Riva', 'rivabase.ai'],
  ['Square', 'squareup.com'],
  ['Tinkera', 'tinkera.ai', 'tinker.ai'],
  ['Vagaro', 'vagaro.com'],
  ['VandalSyn', 'vandalsyn.com'],
  ['Velbok', 'velbok.com'],
  ['Venue Ink', 'venue.ink'],
  ['Zeely AI', 'zeely.ai']
];

const searchKey = value => value.toLowerCase().replace(/[^a-z0-9]/g, '');

export function searchDirectory(query) {
  const key = searchKey(query);
  if (key.length < 2) return [];

  const matches = directory.filter(entry => entry.some(value => searchKey(value).includes(key)));
  if (matches.length) {
    return matches.slice(0, 5).map(([name, domain]) => ({
      name, website: 'https://' + domain, reason: ''
    }));
  }

  const domain = query.trim().match(/^(?:https:\/\/)?((?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,})\/?$/i)?.[1];
  return domain ? [{ name: domain.replace(/^www\./i, ''), website: 'https://' + domain.toLowerCase(), reason: '' }] : [];
}
