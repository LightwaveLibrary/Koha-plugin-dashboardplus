#!/usr/bin/perl
# Tests for the parts of Stats.pm that need no database.
# Run from plugin/: prove -I. -It/lib t/
use strict;
use warnings;
use Test::More;

use Koha::Plugin::Com::LightwaveLibrary::DashboardPlus::Stats;

my $S   = 'Koha::Plugin::Com::LightwaveLibrary::DashboardPlus::Stats';
my $syt = $S->can('school_year_start');

is $syt->( '08-01', [ 2026, 12, 18 ] ), '2026-08-01', 'after the start: this year';
is $syt->( '08-01', [ 2027, 3, 2 ] ),   '2026-08-01', 'before the start: last year';
is $syt->( '08-01', [ 2026, 8, 1 ] ),   '2026-08-01', 'on the start day';
is $syt->( '8-15',  [ 2026, 8, 14 ] ),  '2025-08-15', 'one-digit month';
is $syt->( 'junk',  [ 2026, 12, 18 ] ), '2026-08-01', 'bad setting: August 1';
is $syt->( '13-01', [ 2026, 12, 18 ] ), '2026-08-01', 'impossible month: August 1';

is_deeply \@Koha::Plugin::Com::LightwaveLibrary::DashboardPlus::Stats::WIDGETS,
    [qw(holds transfers overdues trend hours top_titles collection patrons queues)], 'widget order';
for my $w (@Koha::Plugin::Com::LightwaveLibrary::DashboardPlus::Stats::WIDGETS) {
    ok $S->can($w), "$w has a query";
}

done_testing;
