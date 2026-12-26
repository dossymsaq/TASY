---
name: ozhivshaya-avatarka
description: Делает вертикальный ролик-тренд «ожившая аватарка» — человек вылезает из аватарки своего Instagram-профиля, вешает гирлянду, достаёт ёлку из кнопки Message, зажигает свет, стучит по стеклу и рисует сердце. Используй, когда просят такое же новогоднее видео с профилем, «вылезти из аватарки», «оживить профиль» или адаптировать этот приём под другой праздник или бизнес.
---

# Ожившая аватарка (15 секунд, один дубль)

Референс: https://www.threads.com/@ms.staseya/post/DhX-iAwjjm2 (720×1280, 24 к/с, 15,2 с, без склеек, без речи).

## Порядок работы

1. Собери у пользователя: скриншот его профиля, 1–3 его фото, одежду, повод (по умолчанию Новый год), модель для видео.
2. Подставь одежду и детали в промпт А. Результат — стартовый кадр.
3. Проверь стартовый кадр по списку ниже. С ошибками дальше не иди: видео их только усилит.
4. Подставь те же описания в промпт Б. Результат — видео.
5. Проверь видео, затем запусти `scripts/finish.sh`.

Используй только профиль и лицо самого пользователя или человека, который дал согласие.

## Раскадровка референса

| Время | Действие | Зачем |
|---|---|---|
| 0,0–0,5 | Аватарка увеличена, внутри тёмная ниша. Героиня сидит в круге, ноги свисают поверх текста, в руке гирлянда | Хук: странность видна с первого кадра |
| 0,5–1,5 | Спрыгивает, круг остаётся пустым. Внизу проступает серый пол | Экран становится комнатой |
| 1,5–2,5 | Встаёт, распутывает гирлянду. Аватарка снова обычная, с кольцом и «+» | |
| 2,5–3,5 | Бросает гирлянду вверх, та повисает по краям | Первый взрыв движения |
| 4,0–5,5 | Тянет кнопку Message, это ящик. Из него вырастает ёлка | Главный сюрприз |
| 6,0–7,0 | Идёт влево, жмёт «+» на аватарке | Пауза перед кульминацией |
| 7,0–8,0 | Всё загорается, свет из серого становится золотым, идёт снег | Кульминация ровно в середине |
| 8,5–10,0 | Идёт к камере до крупного плана | |
| 10,0–11,0 | Стучит по стеклу экрана | Обращение к зрителю |
| 11,0–12,0 | Дышит, стекло запотевает | |
| 12,0–13,5 | Рисует пальцем сердце | |
| 13,5–15,0 | Подпирает щёку рукой, подмигивает | Финал-портрет |

Приёмы, которые нельзя терять: камера неподвижна; интерфейс — настоящая стена; каждый предмет интерфейса получает физическую функцию (круг — окно, кнопка — ящик, «+» — выключатель); до 7-й секунды свет холодный и тусклый, после — тёплый.

## Промпт А: стартовый кадр

Модель для картинок с несколькими референсами. Вход: изображение 1 — скриншот профиля 9:16, изображение 2 — фото человека.

```
Edit image 1, a phone screenshot of an Instagram profile, vertical 9:16. Keep every letter, number, icon, highlight and post thumbnail exactly as in image 1, same position, same spelling, sharp. Turn the white background into a real matte light-grey wall, dim cool evening light, soft vignette, the interface looks printed on the wall.
Enlarge the round profile picture about 1.7 times. It is now a real round opening in the wall with a dark empty niche behind it. The person from image 2 sits on its lower edge, facing us, knees together, legs hanging out over the bio text, body small enough to fit inside the circle. Same face, hair and body as image 2, photorealistic, no beautifying. Outfit: [ОДЕЖДА, например: long black strapless dress with a gold buckle, black heels]. One hand holds the edge, the other holds a coil of warm fairy lights. Soft shadow from the legs on the wall. No other changes, no extra text.
```

Проверка на 100 % масштабе:
- имя, цифры, описание и подписи хайлайтс совпадают со скриншотом (в референсе одна подпись превратилась в бессмыслицу);
- лицо похоже, пальцев пять, ног две;
- круг не перекрыл ник, кнопка Message видна целиком;
- на скриншоте нет личных уведомлений, батарея заряжена.

Если текст испорчен, наложи поверх кусок исходного скриншота в Canva, Photoshop или Figma.

## Промпт Б: видео

Режим image-to-video, стартовый кадр — результат А, 9:16, 15 секунд, звук включён. Если модель принимает референсы, добавь фото лица.

```
One continuous 15-second take, locked static camera, no cuts, no zoom. The Instagram profile is a real wall: all text, icons and photos stay sharp, still and unchanged. Photorealistic, natural weight and contact shadows. Same face and outfit throughout: [ОДЕЖДА].
0-1.5s: the person sitting in the round avatar opening smiles, pushes off and jumps down, landing softly on a grey floor that appears at the bottom of the frame. The round opening stays empty and dark.
1.5-3.5s: the avatar returns to a normal small profile photo with a "+" badge. The person untangles the fairy lights and throws them up; they fly around the page and hang along the top and side edges, glowing faintly.
3.5-5.5s: the person grips the "Message" button and pulls it out of the wall like a drawer. A small decorated Christmas tree rises from the drawer and grows to full size, red and gold ornaments.
5.5-7s: the person walks left and presses the "+" badge on the avatar with one finger.
7-8.5s: at the press all fairy lights and the tree light up at once, the light changes from cool grey to warm gold, gentle snow falls.
8.5-10s: the person turns and walks straight to the camera, smiling, into a close-up.
10-11s: knocks twice on the inside of the phone glass.
11-12s: breathes on the glass, a patch of fog appears.
12-13.5s: draws a heart in the fog with one fingertip, the line stays clear.
13.5-15s: rests chin on hand behind the heart, winks and holds still.
Audio: soft magical holiday music, landing thud, tinkling lights, wooden drawer slide, switch click and bright chime at 7s, two glass knocks, breath, finger squeak on glass. No speech, no subtitles.
```

Негативный промпт, если есть поле: `camera movement, cut, zoom, text changing, warped letters, extra fingers, extra people, face change, outfit change, subtitles, watermark`

## Выбор модели

Нужны 15 секунд за один проход, стартовый кадр и встроенный звук. Лимиты меняются — перед оплатой проверь их в самом сервисе.
- **Kling 4.0** — первый выбор: на сайте Kling заявлено до 30 секунд за проход, звук встроен.
- **Seedance** — стандартная версия 2.0 обычно отклоняет референсы с лицом реального человека. Не обходи фильтр: возьми Kling или официальную проверку личности, если сервис её предлагает.
- Чем сделан референс, автор не раскрывает.

Модель даёт меньше 15 секунд? Раздели на две части: 0–7 и 7–15. Последний кадр первой части — стартовый для второй. Стык на вспышке света почти незаметен.

## Если вышло плохо

| Проблема | Что сделать |
|---|---|
| Текст плывёт | Чётче стартовый кадр; «text is printed on the wall and never moves» первой строкой |
| Действия пропущены | Две части; или убрать бросок гирлянды либо дыхание |
| Лицо меняется вблизи | Добавить крупное фото лица; снимать часть 7–15 отдельно |
| Камера едет | Убрать слова про приближение, написать «she moves, the camera does not» |
| Ящик не похож на ящик | «rigid white box with depth, sliding straight toward the camera» |
| Сердце кривое | Отдельная генерация 11–15 с или анимация линии в CapCut |

Сначала сделай 2–4 дешёвых черновика в низком качестве, лучший повтори в высоком.

## Адаптация

Сохрани скелет: вылез → украсил → достал из кнопки → нажал «+» → свет → стекло → знак.
- Наурыз: гирлянда → лента с орнаментом, ёлка → цветущее дерево, снег → лепестки, сердце → тюльпан.
- 8 марта: из ящика растёт букет, снег → лепестки.
- Магазин или доставка: из ящика выезжает товар или коробка, на стекле рисуют скидку. Короткий текст надёжнее наложить в монтаже.

## Финал

`scripts/finish.sh вход.mp4 выход.mp4 [музыка.mp3]` — 1080×1920, 30 к/с, громкость около −14 LUFS, плюс лист кадров для проверки. Трендовую музыку лучше добавлять прямо в Instagram: так безопаснее с правами.

Публикация: обложка — кадр около 0,3 с. Призыв в подписи: «Напиши ОГОНЬ, пришлю инструкцию». Отметь ролик как созданный ИИ.
