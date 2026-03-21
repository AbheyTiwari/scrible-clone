import random
import re


WORD_LIST = [
    # Animals
    "cat", "dog", "elephant", "giraffe", "penguin", "dolphin", "octopus", "kangaroo",
    "tiger", "lion", "panda", "koala", "zebra", "gorilla", "cheetah", "crocodile",
    "flamingo", "parrot", "eagle", "shark", "whale", "jellyfish", "butterfly", "bee",
    # Objects
    "umbrella", "telescope", "backpack", "lantern", "compass", "trumpet", "piano",
    "guitar", "microphone", "camera", "telescope", "clock", "scissors", "mailbox",
    "ladder", "anchor", "balloon", "candle", "diamond", "trophy", "crown", "magnet",
    # Food
    "pizza", "burger", "sushi", "taco", "hotdog", "popcorn", "donut", "waffle",
    "sandwich", "cupcake", "pretzel", "noodles", "dumpling", "ice cream", "lollipop",
    "broccoli", "pineapple", "watermelon", "strawberry", "avocado",
    # Places
    "lighthouse", "castle", "pyramid", "igloo", "treehouse", "windmill", "volcano",
    "island", "cave", "bridge", "museum", "library", "hospital", "airport", "stadium",
    # Actions
    "swimming", "dancing", "skiing", "surfing", "juggling", "climbing", "fishing",
    "bowling", "cycling", "painting", "cooking", "sleeping", "running", "jumping",
    # Vehicles
    "rocket", "submarine", "helicopter", "skateboard", "motorcycle", "tractor",
    "gondola", "spaceship", "airplane", "sailboat", "ambulance", "firetruck",
    # Nature
    "rainbow", "tornado", "thunderstorm", "snowflake", "waterfall", "cactus",
    "mushroom", "sunflower", "mountain", "river", "glacier", "coral",
    # Misc
    "ghost", "robot", "wizard", "pirate", "ninja", "astronaut", "superhero",
    "snowman", "scarecrow", "puppet", "mermaid", "dragon",
]


class WordService:
    def __init__(self, word_list: list[str] | None = None):
        self._words = word_list or WORD_LIST

    def get_random_word(self) -> str:
        return random.choice(self._words)

    def get_word_choices(self, n: int) -> list[str]:
        """Return n unique random words as choices for the drawer."""
        n = max(1, min(n, len(self._words)))
        return random.sample(self._words, n)

    def make_hint(self, word: str, revealed_indices: list[int] | None = None) -> str:
        """Returns '_ _ _ _' style hint, optionally revealing letters at revealed_indices."""
        if not word:
            return ""
        revealed = set(revealed_indices or [])
        return " ".join(c if (i in revealed or c == " ") else "_" for i, c in enumerate(word))

    def get_hint_reveal_schedule(self, word: str, total_hints: int) -> list[list[int]]:
        """
        Pre-compute a schedule of revealed indices for each hint step (1..total_hints).
        Returns a list of index lists (each step is cumulative).
        Uses word as seed for reproducibility.
        """
        indices = [i for i, c in enumerate(word) if c != " "]
        if not indices or total_hints <= 0:
            return [[] for _ in range(total_hints)]
        rng = random.Random(word)  # seeded by word — consistent
        rng.shuffle(indices)
        max_reveal = max(1, int(len(indices) * 0.6))  # reveal at most 60% of chars
        reveals_per_step = max(1, max_reveal // total_hints)
        schedule: list[list[int]] = []
        for step in range(total_hints):
            count = min((step + 1) * reveals_per_step, max_reveal)
            schedule.append(list(indices[:count]))
        return schedule

    def check_guess(self, word: str, guess: str) -> bool:
        return word.strip().lower() == guess.strip().lower()

