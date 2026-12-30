# TASY-ді серверге орнату

## Не керек

- **VPS сервер:** Ubuntu 24.04, кемінде 1 ГБ жад, 20 ГБ диск.
- **Домен:** мысалы, `tasy.kz`. Домен баптауында (DNS) **A** жазбасын сервердің IP-мекенжайына бағыттаңыз.
- Серверде 80 және 443 порттары ашық болуы керек.

Төмендегі `tasy.kz` орнына өз доменіңізді жазыңыз.

## Орнату

Серверге кіріңіз:

```bash
ssh root@СЕРВЕРДІҢ_IP_МЕКЕНЖАЙЫ
```

Docker орнатыңыз:

```bash
apt update && apt install -y git docker.io docker-compose-v2
```

Жобаны жүктеңіз (негізгі тармаққа қосылғаннан кейін `-b ...` бөлігі керек емес):

```bash
git clone -b claude/jolly-babbage-roymra https://github.com/dossymsaq/TASY.git /opt/tasy && cd /opt/tasy
```

Доменді жазыңыз:

```bash
echo "DOMAIN=tasy.kz" > .env
```

Іске қосыңыз:

```bash
docker compose up -d --build
```

Өзіңізді әкімші етіп қосыңыз (телефон мен атыңызды жазыңыз). Құпиясөз экранға бір рет шығады, сақтап алыңыз:

```bash
docker compose exec app npm run -s admin -- +77011234567 "Атыңыз"
```

Енді `https://tasy.kz/app` ашып кіріңіз. CRM сол жақ мәзірде. Курьер мен қолдау қызметкерлерін «Пайдаланушылар» бөлімінде қосасыз.

## Күнделікті жұмыс

Барлық команда `/opt/tasy` қалтасында орындалады.

Жаңа нұсқаны орнату:

```bash
git pull && docker compose up -d --build
```

Қателерді көру:

```bash
docker compose logs --tail 100 app
```

Әкімші құпиясөзін ұмытсаңыз, жаңасын беру:

```bash
docker compose exec app npm run -s admin -- +77011234567
```

## Дерекқор көшірмесі

Көшірме күн сайын өзі жасалады, соңғы 14 күндікі сақталады. Бірақ ол сол сервердің өзінде тұр, сондықтан аптасына бір рет басқа жерге көшіріп алыңыз.

Серверде:

```bash
docker compose cp app:/data/backups ./backups
```

Өз компьютеріңізде:

```bash
scp -r root@СЕРВЕРДІҢ_IP_МЕКЕНЖАЙЫ:/opt/tasy/backups ./tasy-backups
```

Көшірмеде клиенттердің телефондары мен мекенжайлары бар, оны ешкімге жібермеңіз.

### Көшірмеден қалпына келтіру

Күнін өзіңізге керегіне ауыстырыңыз. Қазіргі дерекқор `eski-tasy.sqlite` болып сақталады.

```bash
docker compose stop app
```

```bash
docker compose run --rm app sh -c 'cd /data && for f in tasy.sqlite*; do mv $f eski-$f; done; cp backups/tasy-2027-01-15.sqlite tasy.sqlite'
```

```bash
docker compose start app
```

## Маңызды

**Төлем қолма-қол.** Курьер 750 ₸ сатушыдан (сәлемдемені алғанда) және 750 ₸ сатып алушыдан (тапсырғанда) алады. Онлайн төлем банкпен келісімшарттан кейін қосылады.

`docker compose down -v` командасын орындамаңыз: ол дерекқорды көшірмелерімен бірге жояды.
