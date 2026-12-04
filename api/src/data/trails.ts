type StaticTrail = {
  name: string
  lengthKm: number
  elevationGainM: number | null
}

// Names and lengths: Sépaq, Parc national du Mont-Tremblant, hiking trails
// https://www.sepaq.com/pq/mot/annexes/randonnee_pedestre.dot
// Elevation gain ("Déniv. positif"): Sépaq Guide Découverte, p. 3
// https://www.sepaq.com/resources/docs/pq/mot/mot_guide_visiteur.pdf
// elevationGainM is null when the guide has no matching trail.
export const trails: readonly StaticTrail[] = [
  { name: 'Le Malard', lengthKm: 17.6, elevationGainM: null },
  { name: "L'Ours", lengthKm: 17.1, elevationGainM: null },
  { name: 'Le Toit-des-Laurentides', lengthKm: 14.6, elevationGainM: 960 },
  { name: 'Le Centenaire', lengthKm: 9.6, elevationGainM: 634 },
  { name: 'Le Bois-Franc', lengthKm: 12.2, elevationGainM: 277 },
  { name: 'Le Lac-Poisson', lengthKm: 7.4, elevationGainM: 392 },
  { name: 'La Roche', lengthKm: 5.4, elevationGainM: 340 },
  { name: 'La Corniche', lengthKm: 3.4, elevationGainM: 223 },
  { name: 'Belvédère des Chutes-Croche', lengthKm: 0.72, elevationGainM: 25 },
  { name: 'La Boucle des Chutes-Croche', lengthKm: 13.4, elevationGainM: 282 },
  { name: 'La Coulée', lengthKm: 8.2, elevationGainM: 482 },
  { name: 'Le Lac-des-Femmes', lengthKm: 3.1, elevationGainM: 120 },
  { name: 'La Chute-du-Diable', lengthKm: 1.6, elevationGainM: 96 },
  { name: 'Le Lac-aux-Atocas', lengthKm: 1.5, elevationGainM: 42 },
  { name: 'La Piste-du-Loup', lengthKm: 6.8, elevationGainM: 182 },
  { name: 'Le Carcan', lengthKm: 14, elevationGainM: null },
  { name: "L'Envol", lengthKm: 4, elevationGainM: 266 },
  { name: 'La Chute-aux-Rats', lengthKm: 9.4, elevationGainM: 274 },
  { name: 'Le Renard', lengthKm: 1.3, elevationGainM: 76 },
  { name: 'Les Grandes-Vallées', lengthKm: 4.6, elevationGainM: 268 },
  { name: "Le Lac-de-L'Assomption", lengthKm: 3, elevationGainM: 138 },
  {
    name: "La Boucle du Lac-de-L'Assomption",
    lengthKm: 7,
    elevationGainM: 216,
  },
  { name: 'Le Cerf', lengthKm: 1, elevationGainM: 168 },
]
