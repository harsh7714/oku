import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Heart,
  MessageSquare,
  Share2,
  Send,
  Volume2,
  VolumeX,
  X,
  Play,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useInfiniteScroll } from '../hooks/useInfiniteScroll';
import { formatRelativeTime } from '../utils/formatRelativeTime';
import { getAvatarUrl, getMediaUrl } from '../utils/mediaUrl';
import { getMediaDescriptor } from '../utils/mediaMetadata';
import { renderPostContent } from '../utils/renderPostContent';
import EmptyState from '../components/EmptyState';
import MentionInput from '../components/MentionInput';
import ShareToChatModal from '../components/ShareToChatModal';
import MediaRenderer from '../components/MediaRenderer';
import PostOptionsMenu from '../components/PostOptionsMenu';
import ConfirmDialog from '../components/ConfirmDialog';
import './ReelsPage.css';

const REELS_PAGE_SIZE = 5;

const ReelItem = ({
  post,
  active,
  muted,
  onToggleMute,
  onDelete,
  registerRef,
}) => {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const videoRef = useRef(null);
  const tapTimerRef = useRef(null);

  const [liked, setLiked] = useState(post.likes.includes(user?._id));
  const [likesCount, setLikesCount] = useState(post.likes.length);
  const [showHeartBurst, setShowHeartBurst] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState([]);
  const [commentsCount, setCommentsCount] = useState(post.commentsCount || 0);
  const [commentToDelete, setCommentToDelete] = useState(null);
  const [newComment, setNewComment] = useState('');
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const media = getMediaDescriptor(post.media, post.mediaType);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (active) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  }, [active]);

  const isOwner = post.userId._id === user?._id;

  const handleLike = async () => {
    try {
      const { data } = await api.put(`/posts/${post._id}/like`);
      setLiked(data.liked);
      setLikesCount(data.likesCount);
    } catch (err) {
      console.error('Error liking reel:', err);
      toast.error('Failed to update like');
    }
  };

  const handleDoubleTapLike = () => {
    setShowHeartBurst(true);
    setTimeout(() => setShowHeartBurst(false), 700);
    if (!liked) handleLike();
  };

  const handleVideoTap = () => {
    if (tapTimerRef.current) {
      clearTimeout(tapTimerRef.current);
      tapTimerRef.current = null;
      handleDoubleTapLike();
      return;
    }
    tapTimerRef.current = setTimeout(() => {
      tapTimerRef.current = null;
      const video = videoRef.current;
      if (!video) return;
      if (video.paused) video.play().catch(() => {});
      else video.pause();
    }, 220);
  };

  const openComments = async () => {
    setShowComments(true);
    if (comments.length === 0) {
      try {
        const { data } = await api.get(`/posts/${post._id}/comments`);
        setComments(data);
      } catch (err) {
        console.error('Error fetching comments:', err);
        toast.error('Failed to load comments');
      }
    }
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

  const handleDeleteReel = async () => {
    try {
      await api.delete(`/posts/${post._id}`);
      toast.success('Reel deleted');
      onDelete(post._id);
    } catch (err) {
      console.error('Error deleting reel:', err);
      toast.error('Failed to delete reel');
    }
  };

  return (
    <div className="reel-item" data-post-id={post._id} ref={registerRef}>
      <MediaRenderer
        mediaRef={videoRef}
        src={getMediaUrl(media.url)}
        type={media.type}
        aspectRatio={media.aspectRatio}
        width={media.width}
        height={media.height}
        mode="reel"
        className="reel-media-renderer"
        mediaClassName="reel-video"
        loop
        playsInline
        muted={muted}
        active={active}
        onClick={handleVideoTap}
      />
      {showHeartBurst && (
        <Heart
          className="heart-burst-icon reel-heart-burst"
          size={100}
          fill="white"
        />
      )}

      <button
        className="reel-mute-btn"
        onClick={onToggleMute}
        title={muted ? 'Unmute' : 'Mute'}
      >
        {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
      </button>

      <div className="reel-overlay-bottom">
        <div className="reel-caption-col">
          <div
            className="reel-user-row"
            onClick={() => navigate(`/profile/${post.userId.username}`)}
          >
            <img
              src={getAvatarUrl(post.userId)}
              alt="Avatar"
              className="avatar"
              width="34"
              height="34"
            />
            <span className="reel-username">{post.userId.username}</span>
          </div>
          {post.content && (
            <div className="reel-caption-wrap">
              <p className={`reel-caption ${captionExpanded ? '' : 'clamped'}`}>
                {renderPostContent(post.content, navigate)}
              </p>
              {post.content.length > 100 && (
                <button
                  className="reel-caption-toggle"
                  onClick={() => setCaptionExpanded((e) => !e)}
                >
                  {captionExpanded ? 'less' : 'more'}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="reel-actions-col">
          <button
            className={`reel-action-btn ${liked ? 'active' : ''}`}
            onClick={handleLike}
          >
            <Heart size={22} fill={liked ? 'currentColor' : 'transparent'} />
            <span>{likesCount}</span>
          </button>
          <button className="reel-action-btn" onClick={openComments}>
            <MessageSquare size={22} />
            <span>{commentsCount}</span>
          </button>
          <button
            className="reel-action-btn"
            onClick={() => setShowShareModal(true)}
            title="Share to chat"
          >
            <Share2 size={20} />
          </button>
          {isOwner && (
            <PostOptionsMenu
              onDelete={() => setShowDeleteConfirm(true)}
              deleteLabel="Delete reel"
              optionsLabel="Reel options"
              className="reel-post-options"
              triggerClassName="reel-options-trigger"
            />
          )}
        </div>
      </div>

      {showShareModal && (
        <ShareToChatModal
          postId={post._id}
          onClose={() => setShowShareModal(false)}
        />
      )}

      {showDeleteConfirm && (
        <ConfirmDialog
          title="Delete reel?"
          message="This reel and its media will be permanently removed."
          confirmLabel="Delete reel"
          danger
          onCancel={() => setShowDeleteConfirm(false)}
          onConfirm={() => {
            setShowDeleteConfirm(false);
            handleDeleteReel();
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

      {showComments && (
        <div
          className="reel-comments-panel glass fade-in"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="reel-comments-header">
            <h3>Comments</h3>
            <button
              className="btn-close-modal"
              onClick={() => setShowComments(false)}
            >
              <X size={18} />
            </button>
          </div>
          <div className="comments-list reel-comments-list">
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
                    width="30"
                    height="30"
                  />
                  <div className="comment-bubble">
                    <div className="comment-header">
                      <span className="comment-username">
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
          <form className="comment-form" onSubmit={handleAddComment}>
            <MentionInput
              as="input"
              type="text"
              placeholder="Write a comment..."
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              className="form-input comment-input"
            />
            <button type="submit" className="btn btn-primary btn-comment-send">
              <Send size={14} />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

const ReelsPage = () => {
  const containerRef = useRef(null);
  const itemElsRef = useRef(new Map());
  const visibleRatiosRef = useRef(new Map());
  const [activeId, setActiveId] = useState(null);
  const [muted, setMuted] = useState(true);

  const fetchReelsPage = useCallback(async (page) => {
    const { data } = await api.get(
      `/posts/reels?page=${page}&limit=${REELS_PAGE_SIZE}`
    );
    return data;
  }, []);

  const {
    items: reels,
    setItems: setReels,
    loading,
    hasMore,
    sentinelRef,
  } = useInfiniteScroll(fetchReelsPage);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    visibleRatiosRef.current.clear();

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const id = entry.target.dataset.postId;
          if (entry.isIntersecting && entry.intersectionRatio >= 0.75) {
            visibleRatiosRef.current.set(id, entry.intersectionRatio);
          } else {
            visibleRatiosRef.current.delete(id);
          }
        });

        const mostVisible = [...visibleRatiosRef.current.entries()].sort(
          (a, b) => b[1] - a[1]
        )[0];
        setActiveId(mostVisible?.[0] || null);
      },
      { root: container, threshold: [0, 0.75] }
    );

    itemElsRef.current.forEach((el) => observer.observe(el));
    return () => {
      observer.disconnect();
      visibleRatiosRef.current.clear();
    };
  }, [reels]);

  const registerRef = (id) => (el) => {
    if (el) itemElsRef.current.set(id, el);
    else itemElsRef.current.delete(id);
  };

  const handleDeleteReel = (postId) => {
    setReels((prev) => prev.filter((p) => p._id !== postId));
  };

  if (!loading && reels.length === 0) {
    return (
      <main className="reels-main fade-in">
        <EmptyState
          icon={Play}
          title="No reels yet"
          subtitle="Videos people post will show up here."
        />
      </main>
    );
  }

  return (
    <main className="reels-main fade-in">
      <div className="reels-feed" ref={containerRef}>
        {reels.map((post) => (
          <ReelItem
            key={post._id}
            post={post}
            active={activeId === post._id}
            muted={muted}
            onToggleMute={() => setMuted((m) => !m)}
            onDelete={handleDeleteReel}
            registerRef={registerRef(post._id)}
          />
        ))}
        {hasMore && <div ref={sentinelRef} className="reels-sentinel" />}
      </div>
    </main>
  );
};

export default ReelsPage;
