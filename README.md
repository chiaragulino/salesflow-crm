# SalesFlow AI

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

I dati stanno nel `localStorage` del browser, nella chiave `salesflow-crm-v3`:
aziende, contatti, opportunità (trattative), commerciali, attività (timeline),
appuntamenti e bozze email. Al primo avvio i dati della versione precedente (`salesflow-crm-v2`,
o `salesflow-crm-v1`) vengono convertiti; l'originale non viene modificato e
resta come copia di sicurezza.

All'apertura i dati vengono controllati (`src/crm/repair.ts`). Un campo rovinato non
blocca l'app: i testi essenziali diventano "da completare", le date illeggibili
restano vuote e si leggono "n.d.". L'app elenca cosa controllare e conserva
l'originale in `salesflow-crm-v3-prima-della-riparazione`.

Nella sezione Dati e copie si possono esportare tutti i dati in un file e
reimportarli. L'importazione sostituisce i dati attuali, chiede conferma e ne
conserva una copia in `salesflow-crm-v3-prima-dell-importazione`, ripristinabile.
Il file non comprende le soglie e il lavoro non salvato nell'Assistente.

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
  permette di esportare. L'app salva una copia in
  `salesflow-crm-v3-prima-dell-unione`; se non ci riesce non unisce. Si può
  annullare solo l'ultima unione: tutto il CRM torna a quel momento, quindi si
  perdono anche le modifiche successive.
- Se un contatto cambia azienda, le trattative restano a quella di allora.
- Un contatto con trattative, attività o appuntamenti non si elimina, si archivia: le sue
  vendite restano nei conteggi. Prima vanno concluse le trattative aperte e le
  attività da fare. Riaprire una trattativa lo riporta tra gli attivi.
- Sito e LinkedIn sono link esterni: l'app non scambia dati con quei siti.

## Commerciali

L'anagrafica è nella sezione Commerciali. Un commerciale si disattiva, non si
elimina: resta visibile dove è già assegnato ma non si può più scegliere.

- Un nuovo contatto richiede un commerciale. Quelli già "Non assegnato" restano
  tali e sono evidenziati nell'elenco finché non si completa.
- Il responsabile di una trattativa segue il contatto finché è aperta, a meno
  che venga scelto a mano. Le trattative chiuse tengono il responsabile che
  avevano quando il contatto passa a un altro commerciale; se non ne avevano
  uno, prendono il primo assegnato al contatto.
- I cambi vengono registrati in timeline con il nome precedente e il nuovo.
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

| Fase | Probabilità iniziale |
|---|---|
| Nuovo lead | 5% |
| Qualificazione | 10% |
| Primo contatto | 20% |
| Appuntamento fissato | 30% |
| Proposta inviata | 50% |
| Demo/Offerta | 60% |
| Negoziazione | 75% |
| Contratto da firmare | 90% |
| Vinto | 100%, fissa |
| Perso | 0%, fissa |

Sono valori indicativi, non statistiche. La probabilità si può cambiare a mano:
da quel momento non segue più la fase, finché la trattativa non si chiude.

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
ritardo e dei prossimi 7 giorni, contatti non sentiti da più di 21 giorni e
trattative che richiedono attenzione, oltre agli appuntamenti. Ogni trattativa compare una volta sola, con
tutti i motivi. Il commerciale scelto resta salvato in `salesflow-oggi-commerciale`.

Le soglie si cambiano da questa pagina e stanno nella chiave
`salesflow-soglie-inattivita`:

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

I dati salvati o esportati prima degli appuntamenti si leggono normalmente:
l'elenco parte vuoto.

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
| Avanzamento della fase | Nuovo lead 0, Qualificazione 5, Primo contatto 8, Appuntamento fissato 12, Proposta inviata 16, Demo/Offerta 18, Negoziazione 22, Contratto da firmare 25 |
| Provenienza | Passaparola 10, Sito web, Evento, LinkedIn o Upwork 5, Contatto a freddo 0 |
| Prossima attività | pianificata da oggi in poi 15, solo scaduta 5, nessuna 0 |

Il punteggio del contatto considera tutte le sue trattative aperte; quello della
trattativa solo i propri dati. Le trattative vinte o perse non hanno punteggio.

## Analisi delle chiamate

È una simulazione: `src/crm/callAnalysis.ts` cerca parole ed espressioni in
italiano. Non capisce il contesto, quindi il risultato va sempre controllato.
