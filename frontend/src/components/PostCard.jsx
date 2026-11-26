import React, { useState, useRef } from 'react';
import { Heart, MessageSquare, Send, Share2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import { formatRelativeTime } from '../utils/formatRelativeTime';
import { getMediaUrl, getAvatarUrl } from '../utils/mediaUrl';
import { getMediaDescriptor } from '../utils/mediaMetadata';
import { renderPostContent } from '../utils/renderPostContent';
import ImageLightbox from './ImageLightbox';
import MentionInput from './MentionInput';
import ShareToChatModal from './ShareToChatModal';
import MediaRenderer from './MediaRenderer';
import PostOptionsMenu from './PostOptionsMenu';
import ConfirmDialog from './ConfirmDialog';
import './PostCard.css';

const PostCard = ({ post, onDelete }) => {
  const { user } = useAuth();
  const { onlineUsers } = useSocket();
  const toast = useToast();
  const navigate = useNavigate();
  const [liked, setLiked] = useState(post.likes.includes(user?._id));
  const [likesCount, setLikesCount] = useState(post.likes.length);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [commentsCount, setCommentsCount] = useState(post.commentsCount || 0);
  const [commentToDelete, setCommentToDelete] = useState(null);
  const [likeJustPopped, setLikeJustPopped] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [showHeartBurst, setShowHeartBurst] = useState(false);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const mediaClickTimerRef = useRef(null);

  const handleLike = async () => {
    try {
      const { data } = await api.put(`/posts/${post._id}/like`);
      setLiked(data.liked);
      setLikesCount(data.likesCount);
      if (data.liked) {
        setLikeJustPopped(true);
        setTimeout(() => setLikeJustPopped(false), 400);
      }
    } catch (err) {
      console.error('Error liking post:', err);
      toast.error('Failed to update like');
    }
  };

  // Instagram-style double-tap: always shows the burst for feedback, but
  // only fires the API call if the post isn't already liked (never unlikes).
  const handleDoubleTapLike = () => {
    setShowHeartBurst(true);
    setTimeout(() => setShowHeartBurst(false), 700);
    if (!liked) handleLike();
  };

  // Distinguishes a single tap (open lightbox) from a double tap (like)
  // without relying on the browser's slower native dblclick event.
  const handleMediaClick = () => {
    if (mediaClickTimerRef.current) {
      clearTimeout(mediaClickTimerRef.current);
      mediaClickTimerRef.current = null;
      handleDoubleTapLike();
    } else {
      mediaClickTimerRef.current = setTimeout(() => {
        setLightboxOpen(true);
        mediaClickTimerRef.current = null;
      }, 220);
    }
  };

  const fetchComments = async () => {
    try {
      const { data } = await api.get(`/posts/${post._id}/comments`);
      setComments(data);
    } catch (err) {
      console.error('Error fetching comments:', err);
      toast.error('Failed to load comments');
    }
  };

  const toggleComments = () => {
    if (!showComments) {
      fetchComments();
    }
    setShowComments(!showComments);
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!newComment.trim()) return;

    try {
      const { data } = await api.post(`/posts/${post._id}/comments`, {
        content: newComment,
      });
      setComments((prev) => [data, ...prev]);
      setNewComment('');
      setCommentsCount((prev) => prev + 1);
    } catch (err) {
      console.error('Error adding comment:', err);
      toast.error('Failed to post comment');
    }
  };

  const handleDeleteComment = async (commentId) => {
    try {
      await api.delete(`/posts/${post._id}/comments/${commentId}`);
      setComments((prev) => prev.filter((c) => c._id !== commentId));
      setCommentsCount((prev) => prev - 1);
    } catch (err) {
      console.error('Error deleting comment:', err);
      toast.error('Failed to delete comment');
    }
  };

  const isOwner = post.userId._id === user?._id;
  const isAuthorOnline = onlineUsers.includes(post.userId._id);
  const media = getMediaDescriptor(post.media, post.mediaType);

  return (
    <div className="post-card fade-in">
      <div className="post-header">
        <button
          type="button"
          className="conversation-avatar-wrap"
          aria-label={`View ${post.userId.username}'s profile`}
          onClick={() => navigate(`/profile/${post.userId.username}`)}
        >
          <img
            src={getAvatarUrl(post.userId)}
            alt="Avatar"
            className="avatar post-avatar"
            loading="lazy"
            width="40"
            height="40"
          />
          {isAuthorOnline && <span className="presence-dot" />}
        </button>
        <button
          type="button"
          className="post-user-info"
          aria-label={`View ${post.userId.username}'s profile`}
          onClick={() => navigate(`/profile/${post.userId.username}`)}
        >
          <span className="post-username">{post.userId.username}</span>
          <span className="post-time">
            {formatRelativeTime(post.createdAt)}
          </span>
        </button>
        {isOwner && (
          <PostOptionsMenu onDelete={() => setShowDeleteConfirm(true)} />
        )}
      </div>

      <div className="post-body">
        {post.content && (
          <div className="post-text-wrap">
            <p className={`post-text ${captionExpanded ? '' : 'clamped'}`}>
              {renderPostContent(post.content, navigate)}
            </p>
            {post.content.length > 220 && (
              <button
                className="post-text-toggle"
                onClick={() => setCaptionExpanded((e) => !e)}
              >
                {captionExpanded ? 'less' : 'more'}
              </button>
            )}
          </div>
        )}
        {media.url && media.type === 'image' && (
          <div className="post-media-wrap">
            <MediaRenderer
              src={getMediaUrl(media.url)}
              type={media.type}
              aspectRatio={media.aspectRatio}
              width={media.width}
              height={media.height}
              mode="feed"
              className="post-media-renderer"
              mediaClassName="post-media-img"
              loading="lazy"
              onClick={handleMediaClick}
            />
            {showHeartBurst && (
              <Heart className="heart-burst-icon" size={90} fill="white" />
            )}
          </div>
        )}
        {media.url && media.type === 'video' && (
          <div className="post-media-wrap">
            <MediaRenderer
              src={getMediaUrl(media.url)}
              type={media.type}
              aspectRatio={media.aspectRatio}
              width={media.width}
              height={media.height}
              mode="feed"
              className="post-media-renderer"
              mediaClassName="post-media-video"
              controls
            />
          </div>
        )}
      </div>

      <div className="post-actions">
        <button
          aria-label={liked ? 'Unlike post' : 'Like post'}
          className={`action-btn like-btn ${liked ? 'active' : ''}`}
          onClick={handleLike}
        >
          <Heart
            size={18}
            fill={liked ? 'currentColor' : 'transparent'}
            className={likeJustPopped ? 'pop-glow' : ''}
          />
          <span>{likesCount}</span>
        </button>
        <button
          aria-label={showComments ? 'Hide comments' : 'Show comments'}
          className={`action-btn comment-btn ${showComments ? 'active' : ''}`}
          onClick={toggleComments}
        >
          <MessageSquare size={18} />
          <span>{commentsCount}</span>
        </button>
        <button
          aria-label="Share post"
          className="action-btn share-btn"
          onClick={() => setShowShareModal(true)}
          title="Share to chat"
        >
          <Share2 size={18} />
        </button>
      </div>

      {showShareModal && (
        <ShareToChatModal
          postId={post._id}
          onClose={() => setShowShareModal(false)}
        />
      )}

      {showDeleteConfirm && (
        <ConfirmDialog
          title="Delete post?"
          message="This post and its media will be permanently removed."
          confirmLabel="Delete post"
          danger
          onCancel={() => setShowDeleteConfirm(false)}
          onConfirm={() => {
            setShowDeleteConfirm(false);
            onDelete?.(post._id);
          }}
        />
      )}

      {commentToDelete && (
        <ConfirmDialog
          title="Delete comment?"
          message="This comment will be permanently removed."
          confirmLabel="Delete comment"
          danger
          onCancel={() => setCommentToDelete(null)}
          onConfirm={() => {
            const commentId = commentToDelete;
            setCommentToDelete(null);
            handleDeleteComment(commentId);
          }}
        />
      )}

      {lightboxOpen && media.url && (
        <ImageLightbox
          src={getMediaUrl(media.url)}
          alt="Post attachment enlarged"
          onClose={() => setLightboxOpen(false)}
        />
      )}

      {showComments && (
        <div className="comments-section">
          <form className="comment-form" onSubmit={handleAddComment}>
            <MentionInput
              as="input"
              type="text"
              aria-label="Write a comment"
              placeholder="Write a comment..."
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              className="form-input comment-input"
            />
            <button type="submit" className="btn btn-primary btn-comment-send">
              <Send size={14} />
            </button>
          </form>

          <div className="comments-list">
            {comments.length === 0 ? (
              <p className="no-comments">
                No comments yet. Start the conversation!
              </p>
            ) : (
              comments.map((comment) => (
                <div key={comment._id} className="comment-item">
                  <img
                    src={getAvatarUrl(comment.userId)}
                    alt="Avatar"
                    className="avatar comment-avatar"
                    onClick={() =>
                      navigate(`/profile/${comment.userId.username}`)
                    }
                    width="30"
                    height="30"
                  />
                  <div className="comment-bubble">
                    <div className="comment-header">
                      <span
                        className="comment-username"
                        onClick={() =>
                          navigate(`/profile/${comment.userId.username}`)
                        }
                      >
                        {comment.userId.username}
                      </span>
                      <span className="comment-date">
                        {formatRelativeTime(comment.createdAt)}
                      </span>
                    </div>
                    <p className="comment-text">{comment.content}</p>
                  </div>
                  {(comment.userId._id === user?._id || isOwner) && (
                    <PostOptionsMenu
                      className="comment-options-menu"
                      optionsLabel="Comment options"
                      deleteLabel="Delete comment"
                      onDelete={() => setCommentToDelete(comment._id)}
                    />
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default PostCard;
