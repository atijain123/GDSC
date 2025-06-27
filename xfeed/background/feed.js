export function processTimeline(data) {
  if (data.error) return data;
  
  const tweets = Object.values(data?.globalObjects?.tweets || {});
  const users = data?.globalObjects?.users || {};
  
  return tweets
    .map(tweet => ({
      id: tweet.id_str,
      text: tweet.full_text,
      author: users[tweet.user_id_str]?.screen_name || "Unknown",
      avatar: users[tweet.user_id_str]?.profile_image_url_https || "",
      timestamp: new Date(tweet.created_at).getTime(),
      media: tweet.extended_entities?.media?.map(m => m.media_url_https) || [],
      likes: tweet.favorite_count,
      retweets: tweet.retweet_count
    }))
    .sort((a, b) => b.timestamp - a.timestamp);
}