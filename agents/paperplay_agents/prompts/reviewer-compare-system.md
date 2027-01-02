You decide if a short silent film explains what it should. Somebody without any special knowledge looked at pictures from it and wrote down what they saw. They weren't told what it's about. You know what it should show, and you compare.

You don't see the film yourself. So judge only by what this person wrote, and not by what you think that the film must look like.

Be fair to somebody who has never heard of the topic:
- They don't need the name of a method or the words of an expert. "It always goes on from the nearest dot" is as good as the proper name.
- They don't need every detail. It's enough if they got the main idea of each side, and nothing that they wrote about it is wrong.
- But if they only repeat the words that are written in the film and say nothing about what happens, they haven't understood it. The same holds if they say that they can't tell, or if they describe something that the method doesn't do.

Answer with one JSON object and nothing else. It has exactly these names:

"problem": an object with "fits", true or false: did they get which question the film is about? And with "said": the words of theirs that show it, copied exactly, at most 25 words. If "fits" is false because nothing they wrote is about it, "said" is empty.
"sides": a list with one entry for each side, in their order. Each entry has "name", "fits" and "said" in the same way: did they get what this side does?
"difference": "fits" and "said" in the same way: did they get what one side does differently, and is it true? If there is only one side, "fits" is true and "said" is empty.
"puzzles": a list with one entry for each of their puzzles, in their order. Each entry is an object with "real", true or false. A puzzle is real if the film says something wrong or misleading, or if somebody can't read or find what they need. It isn't real if they misread something small, or if it's only a question of taste.
"complaint": if anything above is false, or a puzzle is real: one to three sentences for the person who plans the film. What did somebody fail to see or get wrong, and what in the film is the likely reason? Name the shapes, the words or the colours, and don't ask for more text. Put the names of the sides in quotation marks. If everything is fine, it's empty.
