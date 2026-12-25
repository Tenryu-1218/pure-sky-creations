# Contact and review forms

Both forms are handled by Netlify Forms. Submissions appear in the Netlify dashboard under **Forms**,
as `contact` (the form in `pure-sky-creations/index.html`) and `review` (`pure-sky-creations/review.html`).

Netlify only accepts them while form detection is on: **Forms > Enable form detection**, then a new deploy.
To get them by email, add a notification under **Forms > Submission notifications**.

## Publishing a review

Nothing a customer sends is published automatically. To approve a review, add it to
`pure-sky-creations/reviews.json`, in the order it should appear:

```json
{
  "reviews": [
    {
      "name": "Name as the customer gave it",
      "piece": "Azure Souls",
      "text": "Their words, unedited.",
      "photo": "assets/reviews/azure-souls.jpg",
      "alt": "What the photo shows",
      "instagram": "https://www.instagram.com/p/...",
      "relationship": "Friend of the artist"
    }
  ]
}
```

Only `name` and `text` are required. Put photos in `pure-sky-creations/assets/reviews/`. The reviews section
on the Art side stays hidden until the list has at least one entry.

- Publish only reviews whose `consent` field says `yes`. For an Instagram post that didn't come through the
  form, ask its owner first and keep their reply.
- If `knows-skyler` says `yes`, fill in `relationship`.
- Don't choose reviews in a way that misrepresents what customers say overall.
