# TII Logs Analyzer for AbracaDABra
This web interface allows you to analyze TII logs generated with the "AbracaDABra" software, generating clear summaries of static DAB bandscans, including details related to detections, transmitter locations, TII codes, etc.
<br>
<br>
It is also possible to analyze mobile reception measurements (made from a car, for example) to verify reception of one or more multiplexes along a specific route. 
<br>
<br>
Reception points can be viewed on a map, and it is possible to filter the view to a specific transmitter (if multiple transmitters were received for a same multiplex). 
<br>
Potential SFN conflict zones (with exceeded guard interval, which can affect decoding quality) can also be recognized.
<br>
<br>
For optimal performance, it is recommended to import logs created with V4 or later. Logs from earlier versions may work fully or partially, but this is not guaranteed.
<br>
<br>
💡 Documentation about the tool is available by [clicking here.](https://github.com/LucasGallone/AbracaDABra-TII-Logs-Analyzer/wiki) It explains how the interface and functions work.
<br>
<br>
AbracaDABra is a DAB and DAB+ Software Defined Radio (SDR) application, made by [@KejPi](https://github.com/KejPi/).
<br>
To learn more about it, [click here.](https://github.com/KejPi/AbracaDABra)

- - -

👉 To access the interface, [click here.](https://lucasgallone.github.io/AbracaDABra-TII-Logs-Analyzer/)
<br>
Otherwise, copy and paste the following URL: `https://lucasgallone.github.io/AbracaDABra-TII-Logs-Analyzer/`

- - -

## Log database

Imported logs can be saved in a local SQLite database that lives in your browser (nothing is uploaded anywhere). Stored logs can be analysed again later, alone or combined, without re-importing the CSV files.

- **Save analysed logs in the database**: when ticked, every CSV you analyse is stored. A file that is already stored is recognised by its content and skipped.
- **Import dab-tx-list.csv**: imports the transmitter list AbracaDABra downloads from FMLIST (on Linux: `~/.cache/AbracaDABra/TII/dab-tx-list.csv`). Transmitter data (site, coordinates, power, antenna height) is then stored once per transmitter instead of in every log line. Re-import it after AbracaDABra updates the list.
- **Export database / Replace from file…**: download the database as a `.sqlite3` file (for backup, another browser, or tools such as `sqlite3` or DB Browser for SQLite), or restore one.

The schema is in [`src/lib/db/schema.ts`](src/lib/db/schema.ts).

- - -

## Static Scan mode

<img width="1918" alt="tii-analyzer1" src="https://github.com/user-attachments/assets/b8e2f8ef-f1de-4877-b32a-ff250ee38f01" />
<img width="1918" alt="tii-analyzer2" src="https://github.com/user-attachments/assets/7f530a02-6ab7-4932-9793-83d1164f2db1" />
<img width="1918" alt="tii-analyzer3" src="https://github.com/user-attachments/assets/f4ea9dad-255f-4f9e-83c1-0b8990275a98" />
<img width="1918" alt="tii-analyzer4" src="https://github.com/user-attachments/assets/1c848f42-5ff6-4945-a67d-370380f21454" />

- - -

## Mobile Scan mode

<img width="1918" alt="tii-analyzer-mobile-1" src="https://github.com/user-attachments/assets/1fa93957-ec46-4e53-bd0e-eb7aee6b3ada" />
<img width="1918" alt="tii-analyzer-mobile-2" src="https://github.com/user-attachments/assets/8a6cabd5-4ffd-437f-a114-b67512b1f8b5" />
<img width="1918" alt="tii-analyzer-mobile-3" src="https://github.com/user-attachments/assets/7db122f2-0166-43ff-b38d-bc85b7549f62" />
<img width="1918" alt="tii-analyzer-mobile-4" src="https://github.com/user-attachments/assets/93f3dd5f-145b-442e-a592-3e30b53df20b" />

- - -

If you notice any bug (despite the tests I have carried out), do not hesitate to report it in the [Issues](https://github.com/LucasGallone/AbracaDABra-TII-Logs-Analyzer/issues) section.
