<?php

declare(strict_types=1);

namespace App\Services;

use App\Enums\ApplicationSource;
use App\Enums\ApplicationStatus;
use App\Enums\WorkMode;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * @phpstan-type StatsPayload array{
 *     total: int,
 *     by_status: array<string, int>,
 *     by_source: array<string, int>,
 *     by_work_mode: array<string, int>,
 *     interview_rate: float,
 * }
 */
class StatsService
{
    private const int CACHE_TTL_SECONDS = 600;

    public function cacheKey(int $userId): string
    {
        return "stats:user:{$userId}";
    }

    /**
     * @return StatsPayload
     */
    public function forUser(int $userId): array
    {
        /** @var StatsPayload */
        return Cache::remember(
            $this->cacheKey($userId),
            self::CACHE_TTL_SECONDS,
            fn (): array => $this->computeForUser($userId),
        );
    }

    public function forgetForUser(int $userId): void
    {
        Cache::forget($this->cacheKey($userId));
    }

    /**
     * @return StatsPayload
     */
    private function computeForUser(int $userId): array
    {
        $byStatus = $this->countGroupedBy(
            $userId,
            'status',
            array_map(static fn (ApplicationStatus $case): string => $case->value, ApplicationStatus::cases()),
        );

        $bySource = $this->countGroupedBy(
            $userId,
            'source',
            array_map(static fn (ApplicationSource $case): string => $case->value, ApplicationSource::cases()),
        );

        $byWorkMode = $this->countGroupedBy(
            $userId,
            'work_mode',
            array_map(static fn (WorkMode $case): string => $case->value, WorkMode::cases()),
        );

        $total = array_sum($byStatus);

        return [
            'total' => $total,
            'by_status' => $byStatus,
            'by_source' => $bySource,
            'by_work_mode' => $byWorkMode,
            'interview_rate' => $this->computeInterviewRate($userId, $total),
        ];
    }

    /**
     * @param  list<string>  $allKeys
     * @return array<string, int>
     */
    private function countGroupedBy(int $userId, string $column, array $allKeys): array
    {
        $counts = array_fill_keys($allKeys, 0);

        $rows = DB::table('applications')
            ->select($column)
            ->selectRaw('COUNT(*) as aggregate')
            ->where('user_id', $userId)
            ->groupBy($column)
            ->get();

        foreach ($rows as $row) {
            $key = (string) $row->{$column};
            $counts[$key] = (int) $row->aggregate;
        }

        return $counts;
    }

    private function computeInterviewRate(int $userId, int $total): float
    {
        if ($total === 0) {
            return 0.0;
        }

        $interviewStatuses = [
            ApplicationStatus::Interview->value,
            ApplicationStatus::Offer->value,
            ApplicationStatus::Accepted->value,
        ];

        $reachedInterviewCount = DB::table('applications')
            ->where('user_id', $userId)
            ->where(function (Builder $query) use ($interviewStatuses): void {
                $query
                    ->whereIn('status', $interviewStatuses)
                    ->orWhereExists(function (Builder $subQuery) use ($interviewStatuses): void {
                        $subQuery
                            ->selectRaw('1')
                            ->from('application_events')
                            ->whereColumn('application_events.application_id', 'applications.id')
                            ->whereIn('application_events.to_status', $interviewStatuses);
                    });
            })
            ->count();

        return round(($reachedInterviewCount / $total) * 100, 2);
    }
}
