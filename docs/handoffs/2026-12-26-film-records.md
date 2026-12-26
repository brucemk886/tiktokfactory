# Film records and films that failed (2026-12-26)

## Goal

One page that says where every ordered film stands, how long each step took and why one failed. A storyboard that the template cannot draw is refused while its writer can still correct it.

## Decisions

- `/psychology-studio-films` (出片记录) lists films from new to old. An order without a film yet is one row for all its ratios. `factory-cloud/src/studio-films.js` joins remix, storyboard task and film; `GET films` and `POST films/:id/retry` are also in the unified API.
- `task_id` on films and `remix_id` on storyboard tasks link the steps. Migration `0116_studio_film_records.sql` adds them and links older films by time.
- A retry repeats the order: template, ratio, characters and sound. A film that was ordered again cannot be retried twice.
- 并排播放 plays the original video, muted, in step with the film. A remix is compared with the video it was written from.
- 画面由谁写 defaults to the AI on the PC. Only a choice made by hand is remembered (`lb-film-writer`; the older `lb-writer` is ignored).
- 缺素材 is gone: the state names the reason and has the way out next to it. A hit without words has no speech, because hits are listened to before they are imported.
- `template.needs` lists the parameters that a stick-figure prop cannot do without. `propProblem` in `scripts/studio-script.js` checks them, and that the person a prop belongs to is in the shot. People inside a thought or story may only hold a phone, which is now drawn with them.
- The PC reports the end of a job again for about ten minutes when the connection is lost. `retry: true` marks a repeated report, which the cloud ignores once the job has ended.

## Not done

- A job whose PC is switched off for good still shows as running.
- Wrong words in the recognised texts are still corrected by hand.

## Going live

Migration, then the cloud, then `git pull` and restart of the factory program on the PC. In between, an older PC program cannot draw a phone in a thought.
