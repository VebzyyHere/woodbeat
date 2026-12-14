# Artwork-Quellen

Diese Dateien liegen bewusst **nicht** in `public/` — alles dort wird beim
Build nach `dist/` kopiert und mit deployt, auch wenn die Seite es nie lädt.

- `banner.jpg` — das offizielle Banner-Artwork. Früheres Motiv mit gebogener Wortmarke.

- `woodbeat-cover.png` — quadratisches Cover (1000×1000) für die
  Spotify-Playlist. Wird von Hand in Spotify hochgeladen.

Das Link-Vorschaubild `public/og-image.png` wird dagegen ausgeliefert und
gehört deshalb dorthin.

## Webauftritt 2027

Die Lichtung im Quer- und Hochformat (stueckle.webp, stueckle-hoch.webp),
das DJ-Pult (platten.webp) und das Lager (camp.webp) sind für die Seite
generierte Illustrationen im Siebdruckstil (OpenAI ImageGen). Sie zeigen
keinen konkreten Veranstaltungsort und keine Aufnahmen aus dem Freundeskreis.
Die WebP-Dateien liegen in public/. Die Druckmaske druck.png ist eine
prozedurale Rauschtextur. Die gebogene Wortmarke und das Baumzeichen
sind eigenständige SVG-Zeichnungen.

og-image.png ist ein Render des Einstiegs ohne Navigation und Bedienelemente
bei 1200 × 630 Pixeln, als indizierte PNG-Datei für den Gruppenchat.

Die schematische Gartenstrecke in public/garten.svg ist eine handgezeichnete
Vektorgrafik für die Navigation. Sie enthält keine Koordinaten und bildet
den tatsächlichen Lageplan nicht ab. Das persönliche PNG für den Festivalpass
entsteht im Browser aus der bestehenden Lichtung und der Wortmarke.
