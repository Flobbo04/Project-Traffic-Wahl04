# 3D-Simulation: Phantomstau auf der Ringstraße

Interaktive three.js-Version der Simulation aus `traffic.ipynb`
(Optimal-Velocity-Modell, explizites Euler-Verfahren, Sugiyama-Experiment).

## Starten

1. Doppelklick auf **`start.bat`** (startet `serve.py` und öffnet den Browser).
2. Die Seite läuft unter **<http://phantomstau.localhost:8000>** (alternativ <http://localhost:8000>).
   Namen mit der Endung `.localhost` leiten Chrome, Edge und Firefox automatisch auf den eigenen Rechner um.
3. Anderer Name oder Port: `python serve.py --name ringstrasse --port 8080`
   → <http://ringstrasse.localhost:8080>. Ist der Port belegt, wird automatisch der nächste freie genommen.

> `index.html` nicht direkt per Doppelklick öffnen – ES-Module und das Laden von 3D-Modellen
> brauchen einen Webserver.

three.js (Version 0.170.0) wird beim ersten Öffnen vom CDN geladen. Für die Nutzung **ohne Internet**
einmalig `setup_offline.ps1` ausführen; danach wird automatisch die lokale Kopie in `vendor/` verwendet:

```powershell
powershell -ExecutionPolicy Bypass -File .\setup_offline.ps1
```

## Einstellbare Werte

| Regler | Bereich | Wirkung |
|---|---|---|
| Zeitschritt Δt (Abtastrate) | 0,002 – 0,3 s | sofort; ab ≈ 0,1 s kollidieren die Autos (vgl. Aufgabe 9) |
| Reaktionszeit τ (Mittelwert) | 0,1 – 1,0 s | sofort; a = 1/τ. Unter τ_c ≈ 0,32 s löst sich der Stau auf |
| Standardabweichung σ von τ | 0 – 0,5 s | sofort; jeder Fahrer hat τ_n = max(0,1 s, τ + σ·z_n) mit festem z_n ~ N(0, 1) |
| Anzahl Fahrzeuge N | 2 – 60 | Neustart; optional mit konstanter Dichte (L = N · 230/22 m) |
| Simulationstempo | 1× – 40× | Simulationssekunden pro echter Sekunde |
| Seed | ganze Zahl | reproduzierbare Anfangsstörung |

Leertaste = Pause/Weiter. Kamera: frei (Maus ziehen/scrollen), von oben, oder hinter Auto 0.

Rechts oben stehen die Werte aus Abschnitt 5.2: s\*, v\*, V′(s\*) im Vergleich zu a/2 und die kritische
Reaktionszeit τ_c. Rechts unten läuft das Weg-Zeit-Diagramm aus Aufgabe 8 live mit.

## Unterschiedliche Fahrer

Mit σ > 0 reagiert jeder Fahrer anders: z_n > 0 heißt langsamer (z. B. ältere Fahrer), z_n < 0
schneller (z. B. Rennfahrer, Untergrenze 0,1 s). Die Werte z_n werden aus dem Seed gezogen und
bleiben fest, wenn τ oder σ verändert werden – man sieht also live, wie derselbe Fahrer schneller
oder langsamer wird. Über „Autos färben nach → Reaktionszeit“ erkennt man die Fahrertypen
(blau = schnell, violett = langsam).

Beobachtungen (je 900 s, Standardwerte sonst):

- Das OV-Modell verhindert keine Unfälle. Auch ohne Streuung fahren die Autos ab τ ≈ 0,45 s
  aufeinander auf, unabhängig von Δt. Schon **ein einzelner** Fahrer mit τ ≈ 0,6 s reicht für einen
  Auffahrunfall. Mit τ = 0,4 s kollidieren daher schon ab σ ≈ 0,05 s manche Läufe.
- Bei τ = 0,3 s (eigentlich stabil, kein Stau) kann eine Streuung von σ = 0,2 s trotzdem einen Stau
  auslösen – die langsamen Fahrer liegen über τ_c.
- Das Stabilitätskriterium V′(s\*) > a/2 im Infofeld gilt streng nur für gleiche Fahrer; es wird mit
  dem mittleren τ berechnet.

## Eigenes Automodell (optional)

Ohne Modell wird ein einfaches prozedurales Auto gezeichnet. Für ein echtes Modell, z. B. aus dem
**Kenney Car Kit** (CC0, <https://kenney.nl/assets/car-kit>):

1. ZIP herunterladen und entpacken.
2. Aus dem Ordner mit den GLB-Modellen z. B. `sedan.glb` nach `web/assets/models/car.glb` kopieren.
3. Liegt dort ein Ordner `Textures`, diesen ebenfalls nach `web/assets/models/Textures` kopieren.
4. Seite neu laden. Das Modell wird automatisch auf ℓ = 4,4 m skaliert.
   Fährt es rückwärts, `?flip=1` an die URL hängen (http://localhost:8000/?flip=1).

## Dateien

| Datei | Inhalt |
|---|---|
| `sim.js` | OV-Modell + Euler (Port von `trafficGap`, `trafficVelocity`, `trafficInitialValues`, `trafficEuler`) |
| `scene.js` | three.js-Szene: Ringstraße, Bäume, Autos, Kameras |
| `spacetime.js` | mitlaufendes Weg-Zeit-Diagramm |
| `colors.js` | Farbskala RdYlGn wie im Notebook |
| `main.js` | Hauptschleife und Bedienfeld |
| `test/sim.test.mjs` | Abgleich mit dem Notebook: `node test/sim.test.mjs` |

## Hinweise zur Umsetzung

- Die Simulationszeit ist von der Bildrate entkoppelt: pro Bild werden `Tempo · Δt_Bild / Δt`
  Euler-Schritte gerechnet. Δt ist also eine echte numerische Einstellung, kein Zeitlupenregler.
- Die Zufallsstörung nutzt einen eigenen Seed-Generator (mulberry32), daher sind die Startpositionen
  nicht identisch mit NumPy bei gleichem Seed. Mit denselben Startwerten stimmen JS und Python bis auf
  ~10⁻¹¹ überein (getestet über 300 s).
- Im Notebook speichert `trafficEuler()` den Zustand nach Schritt k unter der Zeit `k*dt` – die
  gespeicherten Zeiten sind dadurch um Δt verschoben und t = 0 kommt doppelt vor. Korrekt wäre
  `t.append((k+1)*dt)` mit der Bedingung `(k+1) % nout == 0`.
