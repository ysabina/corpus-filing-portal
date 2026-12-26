# 0013 Episodes and account name

Context: The careers section should feel like a story game. Each role becomes a season of episodes in an office, and each episode ends with a task.

Choice: Episodes are written in `corpus/careers/episodes.py` and served from `GET /v1/careers/{id}/episodes`. Careers without written episodes get a generated "Day One" pilot. Episodes based on real events show a fact card with source URLs. All dialogue is labelled FICTIONAL and kept apart from those facts. Choices add boss points and points to four traits (judgement, nerve, rapport, rigour), and each episode's points count only once. Episode n+1 unlocks after episode n's task, which is an existing case or problem, is solved, so every graded number still comes from code. Progress syncs through the existing last-write-wins state. The dashboard greeting uses the account `display_name`. When signed out it shows "Welcome.".

Reason: This reuses graded tasks instead of adding a new grader, and it keeps real facts cited.

Alternatives: Model-generated plots, rejected because they are not checkable. Video cut scenes, rejected because of their weight and cost.
