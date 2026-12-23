import * as React from 'react';
import { cn } from '@/lib/utils';

export interface AvatarProps extends React.HTMLAttributes<HTMLDivElement> {
  src?: string;
  alt?: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  shape?: 'circle' | 'square';
  status?: 'online' | 'offline' | 'busy' | 'away';
  statusPosition?: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
}

const sizeStyles = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-12 w-12 text-base',
  xl: 'h-16 w-16 text-lg',
  '2xl': 'h-24 w-24 text-2xl',
};

const statusSizeStyles = {
  xs: 'h-1.5 w-1.5',
  sm: 'h-2 w-2',
  md: 'h-2.5 w-2.5',
  lg: 'h-3 w-3',
  xl: 'h-3.5 w-3.5',
  '2xl': 'h-4 w-4',
};

const statusColors = {
  online: '#047857',
  offline: '#94A3B8',
  busy: '#B91C1C',
  away: '#B45309',
};

const statusPositions = {
  'bottom-right': 'bottom-0 right-0',
  'bottom-left': 'bottom-0 left-0',
  'top-right': 'top-0 right-0',
  'top-left': 'top-0 left-0',
};

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function Avatar({
  className,
  src,
  alt,
  name,
  size = 'md',
  shape = 'circle',
  status,
  statusPosition = 'bottom-right',
  ...props
}: AvatarProps) {
  const shapeClass = shape === 'circle' ? 'rounded-full' : 'rounded-lg';
  const hasImage = src && src.length > 0;

  return (
    <div
      className={cn('relative inline-flex shrink-0', sizeStyles[size], shapeClass, className)}
      {...props}
    >
      {hasImage ? (
        <img
          src={src}
          alt={alt || name || 'Avatar'}
          className={cn('h-full w-full object-cover', shapeClass)}
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
      ) : (
        <div
          className={cn(
            'flex h-full w-full items-center justify-center bg-[#E8EEF5] text-[#475569] font-semibold',
            shapeClass
          )}
          aria-label={name}
        >
          {name ? getInitials(name) : '?'}
        </div>
      )}

      {status && (
        <span
          className={cn(
            'absolute rounded-full border-2 border-white',
            statusSizeStyles[size],
            statusPositions[statusPosition]
          )}
          style={{ backgroundColor: statusColors[status] }}
          aria-label={`Status: ${status}`}
        />
      )}
    </div>
  );
}

export interface AvatarGroupProps {
  avatars: (AvatarProps & { id: string })[];
  max?: number;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  className?: string;
}

export function AvatarGroup({ avatars, max = 5, size = 'md', className }: AvatarGroupProps) {
  const visibleAvatars = avatars.slice(0, max);
  const remainingCount = avatars.length - max;

  return (
    <div className={cn('flex -space-x-2', className)} aria-label={`${avatars.length} people`}>
      {visibleAvatars.map((avatar, index) => (
        <Avatar
          key={avatar.id}
          {...avatar}
          size={size}
          className={cn('ring-2 ring-white', index === 0 && 'ring-0', avatar.className)}
        />
      ))}
      {remainingCount > 0 && (
        <div
          className={cn(
            'flex shrink-0 items-center justify-center bg-[#E8EEF5] text-[#475569] font-semibold',
            sizeStyles[size],
            'rounded-full ring-2 ring-white'
          )}
          aria-label={`${remainingCount} more people`}
        >
          +{remainingCount}
        </div>
      )}
    </div>
  );
}