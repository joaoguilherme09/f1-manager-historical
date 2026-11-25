// Nomes fictícios para funcionários (a equipe técnica é gerada pelo jogo).
export const FIRST = {
  gb: ['James', 'Oliver', 'Thomas', 'Sarah', 'Emma', 'Richard', 'Paul', 'Andrew', 'Claire', 'Simon', 'Mark', 'Rachel'],
  it: ['Marco', 'Luca', 'Giulia', 'Alessandro', 'Paolo', 'Chiara', 'Matteo', 'Stefano', 'Francesca', 'Davide'],
  de: ['Jürgen', 'Stefan', 'Katrin', 'Markus', 'Andreas', 'Lena', 'Tobias', 'Frank', 'Sabine'],
  fr: ['Pierre', 'Julien', 'Camille', 'Nicolas', 'Antoine', 'Élodie', 'Laurent', 'Mathieu'],
  br: ['Rafael', 'Camila', 'Thiago', 'Fernanda', 'Gustavo', 'Juliana', 'Bruno', 'Larissa'],
  jp: ['Takumi', 'Haruka', 'Kenji', 'Yui', 'Daisuke', 'Akira'],
  es: ['Javier', 'Lucía', 'Pablo', 'Marta', 'Sergio', 'Elena'],
};
export const LAST = {
  gb: ['Clarke', 'Hughes', 'Bennett', 'Fowler', 'Hartley', 'Morgan', 'Whitmore', 'Ashby', 'Lockwood', 'Pemberton', 'Sinclair', 'Hale'],
  it: ['Bianchi', 'Moretti', 'Ricci', 'Ferraro', 'Conti', 'Galli', 'Lombardi', 'Barbieri', 'Marchetti', 'Fontana'],
  de: ['Becker', 'Hoffmann', 'Krüger', 'Wagner', 'Schäfer', 'Neumann', 'Zimmer', 'Brandt'],
  fr: ['Lefèvre', 'Moreau', 'Girard', 'Dubois', 'Fournier', 'Mercier', 'Lambert', 'Rousseau'],
  br: ['Almeida', 'Carvalho', 'Moura', 'Ribeiro', 'Teixeira', 'Barros', 'Nogueira', 'Pacheco'],
  jp: ['Tanaka', 'Sato', 'Watanabe', 'Kobayashi', 'Nakamura', 'Yamada'],
  es: ['García', 'Navarro', 'Romero', 'Serrano', 'Molina', 'Ortega'],
};
export const FLAGS: Record<keyof typeof FIRST, string> = { gb: '🇬🇧', it: '🇮🇹', de: '🇩🇪', fr: '🇫🇷', br: '🇧🇷', jp: '🇯🇵', es: '🇪🇸' };
