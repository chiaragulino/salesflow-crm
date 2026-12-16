# SalesFlow CRM

Prototipo di CRM intelligente, realizzato con Vite, React e TypeScript.

Le funzioni "AI" sono simulate in locale con regole e modelli di testo:
nessuna API key e nessun servizio AI a pagamento.

## Comandi

- `npm install`: installa le dipendenze
- `npm run dev`: avvia l'app su http://localhost:5173
- `npm run build`: controlla i tipi e crea la versione di produzione
- `npm run lint`: controlla il codice
- `npm test`: esegue i test su dati, punteggio e analisi delle chiamate

Se PowerShell blocca `npm`, usa `npm.cmd` (per esempio `npm.cmd run dev`).

## Dati

I dati stanno nel `localStorage` del browser, nella chiave `salesflow-crm-v4`:
aziende, contatti, opportunità (trattative), commerciali, attività (timeline),
appuntamenti, liste di chiamata, post per LinkedIn e bozze email. Al primo avvio i dati della versione precedente (`salesflow-crm-v3`,
`salesflow-crm-v2` o `salesflow-crm-v1`) vengono convertiti; l'originale non viene modificato e
resta come copia di sicurezza.

All'apertura i dati vengono controllati (`src/crm/repair.ts`). Un campo rovinato non
blocca l'app: i testi essenziali diventano "da completare", le date illeggibili
restano vuote e si leggono "n.d.". L'app elenca cosa controllare e conserva
l'originale in `salesflow-crm-v3-prima-della-riparazione`.

L'app non esporta né importa i dati: esistono solo in questo browser. Cancellare i
dati del browser li elimina.

Con l'app aperta in due schede, ogni salvataggio parte dai dati più recenti. Se
però si modifica la stessa voce in entrambe, vale l'ultimo salvataggio.

La prossima attività di una trattativa è la prima attività da fare collegata a
essa, non un campo a parte: così timeline, pipeline e punteggio coincidono.

## Aziende

Il nome dell'azienda sta in un posto solo: contatti e trattative tengono il
collegamento. La scheda azienda riunisce contatti, trattative e attività senza
copiarli. Un contatto può non avere un'azienda.

- Nella conversione dalla v2 i nomi uguali, a meno di maiuscole e spazi, diventano
  una sola azienda. Il responsabile è quello dei suoi contatti, se è uno solo.
- I nomi che differiscono per accenti, punteggiatura o forma giuridica (Srl, SpA...)
  sono segnalati come possibili doppioni e si uniscono solo con conferma. Anche
  un'email già usata da un altro contatto viene segnalata, senza bloccare.
- Prima di unire, la conferma elenca cosa si sposta e quali dati si scartano, e
  l'app salva una copia in
  `salesflow-crm-v3-prima-dell-unione`; se non ci riesce non unisce. Si può
  annullare solo l'ultima unione: tutto il CRM torna a quel momento, quindi si
  perdono anche le modifiche successive.
- Se un contatto cambia azienda, le trattative restano a quella di allora.
- Un contatto con trattative, attività o appuntamenti non si elimina, si archivia: le sue
  vendite restano nei conteggi. Prima vanno concluse le trattative aperte e le
  attività da fare. Riaprire una trattativa lo riporta tra gli attivi.
- Sito e LinkedIn sono link esterni: l'app non scambia dati con quei siti.

## Commerciali

L'anagrafica è in Settings, Commerciali e team, con le trattative assegnate e le
attività svolte da ogni persona. Un commerciale si disattiva, non si
elimina: resta visibile dove è già assegnato ma non si può più scegliere.

- Un nuovo contatto richiede un commerciale. Quelli già "Non assegnato" restano
  tali e sono evidenziati nell'elenco finché non si completa.
- Il responsabile di una trattativa segue il contatto finché è aperta, a meno
  che venga scelto a mano. Le trattative chiuse tengono il responsabile che
  avevano quando il contatto passa a un altro commerciale; se non ne avevano
  uno, prendono il primo assegnato al contatto.
- I cambi vengono registrati in timeline con il nome precedente e il nuovo.
- Ogni attività completata registra chi ne era responsabile in quel momento, e
  resta sua anche dopo una riassegnazione o una disattivazione. Per quelle
  completate prima di questa funzione l'autore non è noto e non viene dedotto.
- Nel Report i contatti contano per il commerciale del contatto, trattative e
  vendite per il responsabile della trattativa.

## Opportunità

Il contatto è una persona, l'opportunità (o trattativa) una singola vendita. Un
contatto può averne più di una, e il suo stato (Lead, Prospect, Cliente) non
dipende dalla loro fase. Ogni opportunità ha un contatto esistente e un
commerciale responsabile, anche diverso da quello del contatto.

La prossima e l'ultima attività si ricavano dalla timeline. Data di chiusura e
storico delle fasi si registrano da soli a ogni cambio di fase; per segnare una
trattativa persa serve il motivo. Più cambi nello stesso giorno contano come uno.

Le fasi sono sei: Nuovo, Qualificato, Preventivo da preparare, Preventivo
inviato, Contratto da preparare, Contratto inviato. Vinto e Perso sono stati
conclusivi: in Trattative si vedono con i filtri Vinte e Perse, non come colonne.

La probabilità la decide chi segue la trattativa: cambiare fase non la modifica.
Vinto vale sempre 100% e Perso 0%. Riaprendo una trattativa conclusa dall'elenco
la probabilità riparte da 0%, perché quella di prima non viene conservata.

### Fasi precedenti

Fino alla versione 3 dei dati le fasi aperte erano otto. All'apertura vengono
convertite (`src/crm/oldStages.ts`); i dati di prima restano in `salesflow-crm-v3`.

| Fase di prima | Fase attuale |
|---|---|
| Nuovo lead | Nuovo |
| Qualificazione, Primo contatto, Appuntamento fissato | Qualificato |
| Proposta inviata, Demo/Offerta, Negoziazione | Preventivo inviato |
| Contratto da firmare | Contratto inviato |

Due trattative dimostrative seguono la loro prossima attività: Configuratore 3D è
in Preventivo da preparare e Portale ordini in Contratto da preparare.

- Valori, probabilità, date e motivi di perdita non cambiano.
- Lo storico conserva ogni passaggio con il nome di allora e quello attuale. I
  giorni nella fase attuale partono dall'ultimo passaggio registrato.
- Gli avanzamenti tra fasi di prima si contano ancora nel loro ordine.
- Nei giorni medi per fase ogni passaggio di prima conta da solo, anche quando due
  di seguito appartengono oggi alla stessa fase.

## Performance

Tutti i calcoli sono in `src/crm/analytics.ts` e partono dalle
trattative. Le trattative contano per il loro responsabile, non per quello del
contatto. I filtri (commerciale, fase, stato, periodo) valgono per tutta la
pagina Report settimanale.

| Indicatore | Regola |
|---|---|
| Create | data di creazione nel periodo |
| Aperte e valore aperto | aperte oggi e create entro la fine del periodo |
| Valore ponderato | somma di valore × probabilità delle aperte |
| Vinte, perse e valori | data di chiusura effettiva nel periodo |
| Tasso di successo | vinte / (vinte + perse) × 100; "n.d." senza concluse o filtrando per fase o stato |
| Valore medio | media di aperte, vinte e perse considerate |
| Ciclo di vendita | giorni medi da creazione a chiusura di vinte e perse |
| Avanzate | ancora aperte alla fine del periodo e in una fase più avanti che all'inizio, o alla creazione se nate nel periodo; ognuna conta una volta |
| Appuntamenti fissati e svolti | registrati nel periodo, anche se poi annullati; avvenuti nel periodo |
| Giorni medi per fase | media di ogni passaggio registrato; per la fase attuale, fino a oggi |

Il valore vinto non è il fatturato incassato: mancano dati su fatture e pagamenti.

Il Report (`src/crm/report.ts`) si apre sulla settimana corrente, da lunedì a
domenica, e confronta il periodo con quello precedente della stessa durata. Se il
periodo è in corso, il confronto usa solo gli stessi giorni. La pipeline aperta
non si confronta: il suo valore nei giorni passati non viene conservato.

## Oggi

La pagina iniziale (`src/crm/today.ts`) dice cosa fare: attività di oggi, in
ritardo e dei prossimi 7 giorni, contatti non sentiti da più di 21 giorni (modificabili) e
trattative che richiedono attenzione, oltre agli appuntamenti. Ogni trattativa compare una volta sola, con
tutti i motivi. Il commerciale scelto resta salvato in `salesflow-oggi-commerciale`.

Le soglie si cambiano in Settings, Preferenze commerciali:

- Senza attività recente: nessuna attività svolta, cambio di fase o creazione da
  più di 14 giorni.
- Da troppo tempo nella stessa fase: più di 30 giorni.
- Chiusura prevista superata: ancora aperta dopo la data prevista.
- In chiusura: data prevista entro 14 giorni.
- Da pianificare: nessuna attività da fare e nessun appuntamento in programma.

## Appuntamenti

Un appuntamento (`src/crm/appointments.ts`) ha titolo, data, ora, contatto e
commerciale responsabile; azienda, trattativa, durata, luogo e note sono
facoltativi. Si crea da Oggi, dal contatto o dalla trattativa.

- Azienda e commerciale vengono proposti dalla trattativa o dal contatto. Dopo il
  salvataggio restano quelli scelti, anche se il contatto cambia.
- Può essere programmato, svolto o annullato. Quelli passati ancora programmati
  compaiono in Oggi come "Da aggiornare".
- Segnarlo svolto aggiorna la data di ultimo contatto, mai all'indietro, ed è
  possibile solo da quel giorno in poi.
- Non cambia mai la fase della trattativa. Quando è programmato vale come prossima
  attività e quando è svolto come ultima attività, anche per punteggio e
  trattative ferme.
- Se la trattativa cambia contatto, quelli programmati la seguono.
- Le attività già presenti restano attività. L'app non invia inviti e non è
  collegata ad alcun calendario.

I dati salvati prima degli appuntamenti si leggono normalmente: l'elenco parte
vuoto. Lo stesso vale per le liste di chiamata.

## Weekly Dialer

La pagina (`src/crm/calls.ts`) prepara le chiamate di una settimana, da lunedì a
domenica, e ne registra l'esito. L'app non telefona e non è collegata a un
centralino: le chiamate si fanno fuori e si registrano a mano.

- La lista si compila a mano; i suggerimenti sono contatti non raggiunti la
  settimana prima, con un'attività prevista o da richiamare.
- Raggiunto: interessato, da richiamare, appuntamento fissato, non interessato.
  Non raggiunto: non risponde, segreteria, occupato, numero errato.
- Una chiamata senza risposta conta come effettuata, ma non aggiorna l'ultimo
  contatto e non è un'attività recente per punteggio e trattative ferme.
- "Da richiamare" crea un'attività con la data del richiamo; "Appuntamento
  fissato" crea l'appuntamento. La fase della trattativa non cambia mai.
- Le chiamate senza esito, per esempio quelle dell'Assistente, contano come
  effettuate ma non come contatti raggiunti.
- Il filtro per commerciale usa per la lista chi deve chiamare, per i conteggi
  delle chiamate chi le ha fatte.

## LinkedIn

Sezione di marketing (`src/crm/posts.ts`) per preparare e pianificare i contenuti
del brand aziendale. Non c'è alcun collegamento con LinkedIn: i post si pubblicano
a mano e poi si segnano come pubblicati. "Programmato" non fa partire nulla.

- Calendario: il mese con i post nei rispettivi giorni. Bozze e programmati si
  spostano trascinandoli o cambiando la data; i pubblicati restano dove sono.
- Lista: tutti i contenuti, con ricerca e filtri. Comprende le bozze senza data.
- Template: sei modelli fissi, uno per tipologia, da cui partire per un post.

I post non entrano in Oggi, Report, KPI e punteggio. Il responsabile è una persona
dell'elenco in Settings.

Nei dati dimostrativi salvati prima di questa sezione vengono aggiunti una volta
sola otto post inventati. La pagina prima raccoglieva prospect: se ce n'erano, i
dati di allora restano in `salesflow-crm-v3-prima-dei-post`.

## Settings

- Commerciali e team: vedi Commerciali.
- Lingua e formati: scrittura di date e importi. Lingua e valuta sono solo
  italiano ed euro.
- Notifiche e promemoria: cosa contare nel numero accanto a Oggi. Nessun avviso
  esce dall'app.
- Preferenze commerciali: giorni lavorativi (un avviso se una data cade altrove),
  soglie delle trattative e intervallo per i richiami.

Le preferenze stanno in `salesflow-impostazioni`, le soglie in
`salesflow-soglie-inattivita`: non modificano i dati del CRM.

## Dati precedenti

I dati salvati prima di data di creazione e storico delle fasi si completano alla
conversione. Se sono quelli dimostrativi vengono completati e ampliati senza cambiare ciò che è stato modificato;
altrimenti la data di creazione resta da indicare e lo storico parte dal primo
cambio di fase. Una trattativa senza contatto riceve un "Contatto da completare".
Per quelle già chiuse senza data di chiusura si usa quella prevista, o il giorno
della conversione se era futura.

## Punteggio

Da 0 a 100, con regole fisse definite in `src/crm/scoring.ts`. I pesi sono una
scelta di progetto, non derivano da dati storici. Alta da 70, media da 40.

| Criterio | Punti |
|---|---|
| Ultimo contatto | entro 7 giorni 25, entro 21 giorni 12, oltre 0 |
| Valore delle trattative aperte | da 20.000 € 25, da 5.000 € 15, sopra zero 8, nessuna 0 |
| Avanzamento della fase | Nuovo 0, Qualificato 5, Preventivo da preparare 12, Preventivo inviato 16, Contratto da preparare 22, Contratto inviato 25 |
| Provenienza | Passaparola 10, Sito web, Evento, LinkedIn o Upwork 5, Contatto a freddo 0 |
| Prossima attività | pianificata da oggi in poi 15, solo scaduta 5, nessuna 0 |

Il punteggio del contatto considera tutte le sue trattative aperte; quello della
trattativa solo i propri dati. Le trattative vinte o perse non hanno punteggio.

## Analisi delle chiamate

L'Assistente si apre dalle schede di contatto e trattativa e dal Weekly Dialer. È
una simulazione: `src/crm/callAnalysis.ts` cerca parole ed espressioni in
italiano. Non capisce il contesto, quindi il risultato va sempre controllato.
