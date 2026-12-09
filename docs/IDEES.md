# Idées pour Race Club

## À venir

- **Adversaires IA sur la piste** : le pilote automatique (`src/core/race/pilote.ts`) est une base ; il faudrait des trajectoires de course (corde, élargir en sortie), des niveaux, et les collisions entre voitures.
- **Médailles** par circuit et par voiture (or, argent, bronze), à partir des temps du pilote automatique.
- **Défi du jour** comme Drift Club et Rallye Club : même circuit et même voiture pour tout le monde.
- **Classement en ligne** (Supabase, comme les autres jeux du club) avec rejeu du tour pour vérifier les temps : il faudra rendre `src/core` déterministe au bit près (fonctions trigonométriques de `dmath.ts` de Drift Club).
- **Boîte manuelle** (palettes au volant), réglages (appui, répartition de freinage).
- **Météo** : pluie, pneus pluie.
- **Relief** : circuits avec dénivelé (le modèle physique de Drift Club gère déjà la pente).
- **Plus de circuits** et un éditeur de plan (coins et rayons) dans le jeu.
- **Personnalisation** des voitures (peintures, livrées, numéros).
- **Commandes tactiles** pour jouer sur téléphone.
- Carrosseries plus détaillées (passages de roues, rétroviseurs).
